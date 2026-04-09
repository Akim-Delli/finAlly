"""FinAlly FastAPI application entry point."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from .database import init_db, get_connection, DEFAULT_TICKERS
from .market import PriceCache, create_market_data_source, create_stream_router
from .routers import portfolio, watchlist, chat, health

# Load .env from project root (two levels up from this file's directory)
_PROJECT_ROOT = Path(__file__).parent.parent.parent
load_dotenv(_PROJECT_ROOT / ".env")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# Shared state — injected into routers via app.state
price_cache = PriceCache()
market_source = create_market_data_source(price_cache)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown lifecycle."""
    # Initialize DB (creates tables + seeds default data if needed)
    init_db()
    logger.info("Database initialized")

    # Load watchlist tickers from DB to start tracking prices
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT ticker FROM watchlist WHERE user_id = 'default'"
        ).fetchall()
    tickers = [row["ticker"] for row in rows] if rows else list(DEFAULT_TICKERS)

    # Start market data background task
    await market_source.start(tickers)
    logger.info("Market data source started with %d tickers", len(tickers))

    # Store shared state on app for router access
    app.state.price_cache = price_cache
    app.state.market_source = market_source

    # Start portfolio snapshot background task (every 30s)
    snapshot_task = asyncio.create_task(
        _snapshot_loop(price_cache), name="portfolio-snapshot-loop"
    )

    yield

    # Shutdown
    snapshot_task.cancel()
    try:
        await snapshot_task
    except asyncio.CancelledError:
        pass
    await market_source.stop()
    logger.info("Market data source stopped")


async def _snapshot_loop(price_cache: PriceCache, interval: float = 30.0) -> None:
    """Record portfolio value snapshots every `interval` seconds."""
    from .routers.portfolio import _record_snapshot

    while True:
        await asyncio.sleep(interval)
        try:
            await _record_snapshot(price_cache)
        except Exception:
            logger.exception("Portfolio snapshot failed")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    app = FastAPI(
        title="FinAlly API",
        description="AI Trading Workstation backend",
        version="0.1.0",
        lifespan=lifespan,
    )

    # API routers
    app.include_router(health.router)
    app.include_router(portfolio.create_router(price_cache), prefix="/api")
    app.include_router(watchlist.create_router(price_cache, market_source), prefix="/api")
    app.include_router(chat.create_router(price_cache, market_source), prefix="/api")
    app.include_router(create_stream_router(price_cache))

    # Serve Next.js static export from frontend/out/
    # Must be mounted last so API routes take precedence
    static_dir = _PROJECT_ROOT / "frontend" / "out"
    if static_dir.exists():
        app.mount("/", StaticFiles(directory=str(static_dir), html=True), name="static")
        logger.info("Serving static frontend from %s", static_dir)
    else:
        logger.warning("Frontend static dir not found: %s (API-only mode)", static_dir)

    return app


app = create_app()
