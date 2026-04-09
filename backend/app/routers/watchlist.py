"""Watchlist API endpoints."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..database import get_connection
from ..market import PriceCache, MarketDataSource

logger = logging.getLogger(__name__)

USER_ID = "default"


class AddTickerRequest(BaseModel):
    ticker: str


def create_router(price_cache: PriceCache, market_source: MarketDataSource) -> APIRouter:
    """Create the watchlist router with injected price cache and market source."""
    router = APIRouter(prefix="/watchlist", tags=["watchlist"])

    @router.get("")
    async def get_watchlist():
        """Return current watchlist tickers with latest prices."""
        with get_connection() as conn:
            rows = conn.execute(
                "SELECT ticker, added_at FROM watchlist WHERE user_id = ? ORDER BY added_at ASC",
                (USER_ID,),
            ).fetchall()

        items = []
        for row in rows:
            ticker = row["ticker"]
            update = price_cache.get(ticker)
            items.append(
                {
                    "ticker": ticker,
                    "added_at": row["added_at"],
                    "price": update.price if update else None,
                    "previous_price": update.previous_price if update else None,
                    "direction": update.direction if update else "flat",
                    "change": update.change if update else 0.0,
                    "change_percent": update.change_percent if update else 0.0,
                }
            )

        return {"watchlist": items}

    @router.post("")
    async def add_ticker(req: AddTickerRequest):
        """Add a ticker to the watchlist and start tracking its price."""
        ticker = req.ticker.upper().strip()
        if not ticker:
            raise HTTPException(status_code=400, detail="Ticker cannot be empty.")

        now = datetime.now(timezone.utc).isoformat()
        with get_connection() as conn:
            existing = conn.execute(
                "SELECT id FROM watchlist WHERE user_id=? AND ticker=?", (USER_ID, ticker)
            ).fetchone()
            if existing:
                raise HTTPException(
                    status_code=409, detail=f"{ticker} is already on the watchlist."
                )

            conn.execute(
                "INSERT INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
                (str(uuid.uuid4()), USER_ID, ticker, now),
            )
            conn.commit()

        # Start tracking price in market data source
        await market_source.add_ticker(ticker)
        logger.info("Added %s to watchlist", ticker)

        return {"ticker": ticker, "added_at": now}

    @router.delete("/{ticker}")
    async def remove_ticker(ticker: str):
        """Remove a ticker from the watchlist."""
        ticker = ticker.upper().strip()
        with get_connection() as conn:
            result = conn.execute(
                "DELETE FROM watchlist WHERE user_id=? AND ticker=?", (USER_ID, ticker)
            )
            conn.commit()
            if result.rowcount == 0:
                raise HTTPException(
                    status_code=404, detail=f"{ticker} is not on the watchlist."
                )

        await market_source.remove_ticker(ticker)
        logger.info("Removed %s from watchlist", ticker)

        return {"ticker": ticker, "removed": True}

    return router
