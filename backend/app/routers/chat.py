"""Chat API endpoint — LLM integration with portfolio context and auto-execution."""

from __future__ import annotations

import json
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..database import get_connection
from ..market import PriceCache, MarketDataSource
from .portfolio import _record_snapshot

logger = logging.getLogger(__name__)

USER_ID = "default"

# LLM config (cerebras-inference skill)
MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}


# --- Pydantic schemas ---

class ChatRequest(BaseModel):
    message: str


class TradeAction(BaseModel):
    ticker: str
    side: str
    quantity: float


class WatchlistChange(BaseModel):
    ticker: str
    action: str  # "add" or "remove"


class LLMResponse(BaseModel):
    message: str
    trades: Optional[list[TradeAction]] = None
    watchlist_changes: Optional[list[WatchlistChange]] = None


# --- Mock response for LLM_MOCK=true ---

_MOCK_RESPONSE = LLMResponse(
    message="Portfolio looks balanced. AAPL is your largest position.",
    trades=[],
    watchlist_changes=[],
)


def create_router(price_cache: PriceCache, market_source: MarketDataSource | None = None) -> APIRouter:
    """Create the chat router with injected price cache and market source."""
    router = APIRouter(prefix="/chat", tags=["chat"])

    @router.post("")
    async def send_message(req: ChatRequest):
        """Send a message to the AI assistant. Returns message + any executed actions."""
        if not req.message.strip():
            raise HTTPException(status_code=400, detail="Message cannot be empty.")

        now = datetime.now(timezone.utc).isoformat()
        user_msg_id = str(uuid.uuid4())

        # Persist user message
        with get_connection() as conn:
            conn.execute(
                "INSERT INTO chat_messages (id, user_id, role, content, actions, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (user_msg_id, USER_ID, "user", req.message, None, now),
            )
            conn.commit()

        # Build portfolio context
        context = _build_portfolio_context(price_cache)

        # Load last 20 conversation messages
        history = _load_history()

        # Call LLM (or mock)
        llm_resp = await _call_llm(req.message, context, history)

        # Auto-execute any trades and watchlist changes
        executed_trades = []
        trade_errors = []
        executed_watchlist = []

        if llm_resp.trades:
            for trade in llm_resp.trades:
                result = await _execute_trade(trade, price_cache)
                if result["success"]:
                    executed_trades.append(result)
                else:
                    trade_errors.append(result)

        if llm_resp.watchlist_changes:
            for change in llm_resp.watchlist_changes:
                result = await _execute_watchlist_change(change, price_cache, market_source)
                executed_watchlist.append(result)

        # Build actions summary for storage
        actions = {
            "trades": executed_trades + trade_errors,
            "watchlist_changes": executed_watchlist,
        }

        # Build final message with trade errors appended if any
        final_message = llm_resp.message
        if trade_errors:
            error_details = "; ".join(e["error"] for e in trade_errors)
            final_message += f"\n\nNote: Some trades could not be executed: {error_details}"

        # Persist assistant response
        assistant_msg_id = str(uuid.uuid4())
        with get_connection() as conn:
            conn.execute(
                "INSERT INTO chat_messages (id, user_id, role, content, actions, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (
                    assistant_msg_id,
                    USER_ID,
                    "assistant",
                    final_message,
                    json.dumps(actions),
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
            conn.commit()

        return {
            "message": final_message,
            "actions": actions,
        }

    return router


def _build_portfolio_context(price_cache: PriceCache) -> str:
    """Build a text summary of the current portfolio for the LLM system prompt."""
    with get_connection() as conn:
        profile = conn.execute(
            "SELECT cash_balance FROM users_profile WHERE id = ?", (USER_ID,)
        ).fetchone()
        positions = conn.execute(
            "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = ?", (USER_ID,)
        ).fetchall()
        watchlist = conn.execute(
            "SELECT ticker FROM watchlist WHERE user_id = ?", (USER_ID,)
        ).fetchall()

    if not profile:
        return "No portfolio data available."

    cash = profile["cash_balance"]
    lines = [f"Cash balance: ${cash:,.2f}"]

    total_value = cash
    if positions:
        lines.append("\nPositions:")
        for row in positions:
            ticker = row["ticker"]
            qty = row["quantity"]
            avg_cost = row["avg_cost"]
            price = price_cache.get_price(ticker) or avg_cost
            market_value = qty * price
            pnl = market_value - qty * avg_cost
            pnl_pct = (pnl / (qty * avg_cost) * 100) if avg_cost else 0.0
            total_value += market_value
            lines.append(
                f"  {ticker}: {qty:.2f} shares @ avg ${avg_cost:.2f}, "
                f"current ${price:.2f}, P&L ${pnl:+.2f} ({pnl_pct:+.1f}%)"
            )
    else:
        lines.append("No open positions.")

    lines.append(f"\nTotal portfolio value: ${total_value:,.2f}")

    if watchlist:
        watched = ", ".join(row["ticker"] for row in watchlist)
        lines.append(f"Watchlist: {watched}")

    return "\n".join(lines)


def _load_history() -> list[dict]:
    """Load last 20 chat messages as LLM message dicts."""
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT role, content FROM chat_messages WHERE user_id = ? "
            "ORDER BY created_at DESC LIMIT 20",
            (USER_ID,),
        ).fetchall()

    # Reverse to chronological order
    return [{"role": row["role"], "content": row["content"]} for row in reversed(rows)]


async def _call_llm(user_message: str, context: str, history: list[dict]) -> LLMResponse:
    """Call the LLM and return a structured response."""
    if os.environ.get("LLM_MOCK", "").lower() == "true":
        return _MOCK_RESPONSE

    api_key = os.environ.get("OPENROUTER_API_KEY", "").strip()
    if not api_key:
        logger.warning("OPENROUTER_API_KEY not set — returning stub response")
        return LLMResponse(
            message="LLM not configured. Set OPENROUTER_API_KEY to enable AI features.",
            trades=[],
            watchlist_changes=[],
        )

    system_prompt = f"""You are FinAlly, an AI trading assistant for a simulated portfolio.
You help users analyze their portfolio, suggest trades, and manage their watchlist.

Current portfolio context:
{context}

Always respond with valid JSON matching this exact schema:
{{
  "message": "Your conversational response",
  "trades": [{{"ticker": "AAPL", "side": "buy", "quantity": 10}}],
  "watchlist_changes": [{{"ticker": "PYPL", "action": "add"}}]
}}

Be concise and data-driven. trades and watchlist_changes are optional arrays (omit or use [] if none).
Only execute trades when explicitly requested or clearly agreed to by the user.
"""

    messages = [{"role": "system", "content": system_prompt}]
    messages.extend(history)
    messages.append({"role": "user", "content": user_message})

    try:
        from litellm import completion

        response = completion(
            model=MODEL,
            messages=messages,
            response_format=LLMResponse,
            reasoning_effort="low",
            extra_body=EXTRA_BODY,
        )
        raw = response.choices[0].message.content
        return LLMResponse.model_validate_json(raw)
    except Exception as e:
        logger.error("LLM call failed: %s", e)
        return LLMResponse(
            message="I encountered an error processing your request. Please try again.",
            trades=[],
            watchlist_changes=[],
        )


async def _execute_trade(trade: TradeAction, price_cache: PriceCache) -> dict:
    """Execute a single trade from the LLM response. Returns result dict."""
    ticker = trade.ticker.upper().strip()
    qty = trade.quantity
    side = trade.side.lower()

    if side not in ("buy", "sell"):
        return {"success": False, "ticker": ticker, "side": side, "error": f"Invalid side: {side}"}

    current_price = price_cache.get_price(ticker)
    if current_price is None:
        return {
            "success": False,
            "ticker": ticker,
            "side": side,
            "error": f"No price available for {ticker}",
        }

    trade_value = qty * current_price
    now = datetime.now(timezone.utc).isoformat()

    with get_connection() as conn:
        profile = conn.execute(
            "SELECT cash_balance FROM users_profile WHERE id = ?", (USER_ID,)
        ).fetchone()
        if not profile:
            return {"success": False, "ticker": ticker, "side": side, "error": "Profile not found"}

        cash = profile["cash_balance"]
        position = conn.execute(
            "SELECT quantity, avg_cost FROM positions WHERE user_id=? AND ticker=?",
            (USER_ID, ticker),
        ).fetchone()

        if side == "buy":
            if trade_value > cash:
                return {
                    "success": False,
                    "ticker": ticker,
                    "side": side,
                    "error": f"Insufficient cash (need ${trade_value:.2f}, have ${cash:.2f})",
                }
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
                return {
                    "success": False,
                    "ticker": ticker,
                    "side": side,
                    "error": f"No position in {ticker}",
                }
            owned_qty = position["quantity"]
            if qty > owned_qty:
                return {
                    "success": False,
                    "ticker": ticker,
                    "side": side,
                    "error": f"Cannot sell {qty} shares, only own {owned_qty}",
                }
            new_cash = cash + trade_value
            remaining = owned_qty - qty
            if remaining < 1e-9:
                conn.execute(
                    "DELETE FROM positions WHERE user_id=? AND ticker=?", (USER_ID, ticker)
                )
            else:
                conn.execute(
                    "UPDATE positions SET quantity=?, updated_at=? WHERE user_id=? AND ticker=?",
                    (remaining, now, USER_ID, ticker),
                )

        conn.execute(
            "UPDATE users_profile SET cash_balance=? WHERE id=?", (new_cash, USER_ID)
        )
        conn.execute(
            "INSERT INTO trades (id, user_id, ticker, side, quantity, price, executed_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), USER_ID, ticker, side, qty, current_price, now),
        )
        conn.commit()

    await _record_snapshot(price_cache)
    logger.info("LLM trade executed: %s %s x%.2f @ $%.2f", side.upper(), ticker, qty, current_price)

    return {
        "success": True,
        "ticker": ticker,
        "side": side,
        "quantity": qty,
        "price": current_price,
        "total": round(trade_value, 2),
    }


async def _execute_watchlist_change(
    change: WatchlistChange,
    price_cache: PriceCache,
    market_source: MarketDataSource | None,
) -> dict:
    """Execute a watchlist add/remove from the LLM response."""
    ticker = change.ticker.upper().strip()
    action = change.action.lower()
    now = datetime.now(timezone.utc).isoformat()

    if action == "add":
        with get_connection() as conn:
            existing = conn.execute(
                "SELECT id FROM watchlist WHERE user_id=? AND ticker=?", (USER_ID, ticker)
            ).fetchone()
            if existing:
                return {"ticker": ticker, "action": action, "status": "already_on_watchlist"}
            conn.execute(
                "INSERT INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
                (str(uuid.uuid4()), USER_ID, ticker, now),
            )
            conn.commit()
        if market_source:
            await market_source.add_ticker(ticker)
        return {"ticker": ticker, "action": action, "status": "added"}

    elif action == "remove":
        with get_connection() as conn:
            result = conn.execute(
                "DELETE FROM watchlist WHERE user_id=? AND ticker=?", (USER_ID, ticker)
            )
            conn.commit()
        if result.rowcount > 0:
            if market_source:
                await market_source.remove_ticker(ticker)
            return {"ticker": ticker, "action": action, "status": "removed"}
        return {"ticker": ticker, "action": action, "status": "not_found"}

    return {"ticker": ticker, "action": action, "status": "unknown_action"}
