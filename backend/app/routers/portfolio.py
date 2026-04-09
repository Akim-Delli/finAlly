"""Portfolio API endpoints: positions, trades, history."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..database import get_connection
from ..market import PriceCache

logger = logging.getLogger(__name__)

USER_ID = "default"


class TradeRequest(BaseModel):
    ticker: str
    quantity: float = Field(gt=0)
    side: str = Field(pattern="^(buy|sell)$")


def create_router(price_cache: PriceCache) -> APIRouter:
    """Create the portfolio router with injected price cache."""
    router = APIRouter(prefix="/portfolio", tags=["portfolio"])

    @router.get("")
    async def get_portfolio():
        """Return positions, cash balance, total value, and unrealized P&L."""
        with get_connection() as conn:
            profile = conn.execute(
                "SELECT cash_balance FROM users_profile WHERE id = ?", (USER_ID,)
            ).fetchone()
            if not profile:
                raise HTTPException(status_code=404, detail="User profile not found")

            cash = profile["cash_balance"]

            rows = conn.execute(
                "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = ?",
                (USER_ID,),
            ).fetchall()

        positions = []
        total_position_value = 0.0

        for row in rows:
            ticker = row["ticker"]
            qty = row["quantity"]
            avg_cost = row["avg_cost"]
            current_price = price_cache.get_price(ticker)
            if current_price is None:
                current_price = avg_cost  # Fallback if price not yet in cache

            market_value = qty * current_price
            cost_basis = qty * avg_cost
            unrealized_pnl = market_value - cost_basis
            pnl_percent = (unrealized_pnl / cost_basis * 100) if cost_basis else 0.0

            total_position_value += market_value
            positions.append(
                {
                    "ticker": ticker,
                    "quantity": qty,
                    "avg_cost": round(avg_cost, 4),
                    "current_price": current_price,
                    "market_value": round(market_value, 2),
                    "unrealized_pnl": round(unrealized_pnl, 2),
                    "pnl_percent": round(pnl_percent, 2),
                }
            )

        total_value = round(cash + total_position_value, 2)

        return {
            "cash_balance": round(cash, 2),
            "total_value": total_value,
            "positions": positions,
        }

    @router.post("/trade")
    async def execute_trade(req: TradeRequest):
        """Execute a market order. Validates cash/shares, updates DB, snapshots portfolio."""
        ticker = req.ticker.upper().strip()
        qty = req.quantity
        side = req.side

        current_price = price_cache.get_price(ticker)
        if current_price is None:
            raise HTTPException(
                status_code=400,
                detail=f"No price available for {ticker}. Add it to the watchlist first.",
            )

        trade_value = qty * current_price
        now = datetime.now(timezone.utc).isoformat()

        with get_connection() as conn:
            profile = conn.execute(
                "SELECT cash_balance FROM users_profile WHERE id = ?", (USER_ID,)
            ).fetchone()
            if not profile:
                raise HTTPException(status_code=404, detail="User profile not found")

            cash = profile["cash_balance"]

            position = conn.execute(
                "SELECT quantity, avg_cost FROM positions WHERE user_id = ? AND ticker = ?",
                (USER_ID, ticker),
            ).fetchone()

            if side == "buy":
                if trade_value > cash:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Insufficient cash. Need ${trade_value:.2f}, have ${cash:.2f}.",
                    )
                new_cash = cash - trade_value

                if position:
                    old_qty = position["quantity"]
                    old_avg = position["avg_cost"]
                    new_qty = old_qty + qty
                    new_avg = (old_qty * old_avg + qty * current_price) / new_qty
                    conn.execute(
                        "UPDATE positions SET quantity=?, avg_cost=?, updated_at=? "
                        "WHERE user_id=? AND ticker=?",
                        (new_qty, new_avg, now, USER_ID, ticker),
                    )
                else:
                    conn.execute(
                        "INSERT INTO positions (id, user_id, ticker, quantity, avg_cost, updated_at) "
                        "VALUES (?, ?, ?, ?, ?, ?)",
                        (str(uuid.uuid4()), USER_ID, ticker, qty, current_price, now),
                    )

            else:  # sell
                if not position:
                    raise HTTPException(
                        status_code=400, detail=f"No position in {ticker} to sell."
                    )
                owned_qty = position["quantity"]
                if qty > owned_qty:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Cannot sell {qty} shares of {ticker}. Only own {owned_qty}.",
                    )

                new_cash = cash + trade_value
                remaining = owned_qty - qty

                if remaining < 1e-9:  # Effectively zero — close position
                    conn.execute(
                        "DELETE FROM positions WHERE user_id=? AND ticker=?",
                        (USER_ID, ticker),
                    )
                else:
                    conn.execute(
                        "UPDATE positions SET quantity=?, updated_at=? WHERE user_id=? AND ticker=?",
                        (remaining, now, USER_ID, ticker),
                    )

            # Update cash
            conn.execute(
                "UPDATE users_profile SET cash_balance=? WHERE id=?", (new_cash, USER_ID)
            )

            # Record trade
            conn.execute(
                "INSERT INTO trades (id, user_id, ticker, side, quantity, price, executed_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), USER_ID, ticker, side, qty, current_price, now),
            )

            conn.commit()

        # Record portfolio snapshot immediately after trade
        await _record_snapshot(price_cache)

        logger.info("Trade executed: %s %s x%.2f @ $%.2f", side.upper(), ticker, qty, current_price)

        return {
            "status": "executed",
            "ticker": ticker,
            "side": side,
            "quantity": qty,
            "price": current_price,
            "total": round(trade_value, 2),
        }

    @router.get("/history")
    async def get_portfolio_history():
        """Return portfolio value snapshots for the P&L chart."""
        with get_connection() as conn:
            rows = conn.execute(
                "SELECT total_value, recorded_at FROM portfolio_snapshots "
                "WHERE user_id = ? ORDER BY recorded_at ASC",
                (USER_ID,),
            ).fetchall()

        return {
            "snapshots": [
                {"total_value": row["total_value"], "recorded_at": row["recorded_at"]}
                for row in rows
            ]
        }

    return router


async def _record_snapshot(price_cache: PriceCache) -> None:
    """Record a portfolio snapshot to the database."""
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        profile = conn.execute(
            "SELECT cash_balance FROM users_profile WHERE id = ?", (USER_ID,)
        ).fetchone()
        if not profile:
            return

        cash = profile["cash_balance"]
        rows = conn.execute(
            "SELECT ticker, quantity FROM positions WHERE user_id = ?", (USER_ID,)
        ).fetchall()

        position_value = sum(
            row["quantity"] * (price_cache.get_price(row["ticker"]) or 0.0) for row in rows
        )
        total_value = cash + position_value

        conn.execute(
            "INSERT INTO portfolio_snapshots (id, user_id, total_value, recorded_at) "
            "VALUES (?, ?, ?, ?)",
            (str(uuid.uuid4()), USER_ID, round(total_value, 2), now),
        )
        conn.commit()
