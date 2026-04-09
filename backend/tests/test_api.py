"""Integration tests for API endpoints: watchlist, health, response shapes."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.database import get_connection, init_db
from app.market import PriceCache
from app.routers import health
from app.routers.watchlist import create_router as create_watchlist_router
from app.routers.portfolio import create_router as create_portfolio_router


USER_ID = "default"


@pytest.fixture
def tmp_db(tmp_path: Path) -> Path:
    return tmp_path / "test.db"


@pytest.fixture(autouse=True)
def patch_db(tmp_db: Path, monkeypatch):
    init_db(tmp_db)
    import app.database as db_module
    monkeypatch.setattr(db_module, "get_db_path", lambda: tmp_db)


@pytest.fixture
def price_cache() -> PriceCache:
    cache = PriceCache()
    for ticker, price in [
        ("AAPL", 190.0), ("GOOGL", 175.0), ("MSFT", 420.0),
        ("AMZN", 185.0), ("TSLA", 250.0), ("NVDA", 875.0),
        ("META", 500.0), ("JPM", 200.0), ("V", 275.0), ("NFLX", 650.0),
    ]:
        cache.update(ticker, price)
    return cache


@pytest.fixture
def mock_market_source():
    source = MagicMock()
    source.add_ticker = AsyncMock()
    source.remove_ticker = AsyncMock()
    source.get_tickers = MagicMock(return_value=["AAPL", "GOOGL"])
    return source


@pytest.fixture
def client(price_cache: PriceCache, mock_market_source):
    app = FastAPI()
    app.include_router(health.router)
    app.include_router(create_portfolio_router(price_cache), prefix="/api")
    app.include_router(create_watchlist_router(price_cache, mock_market_source), prefix="/api")
    return TestClient(app)


# --- Health ---

class TestHealthEndpoint:
    def test_health_returns_ok(self, client: TestClient):
        resp = client.get("/api/health")
        assert resp.status_code == 200
        assert resp.json() == {"status": "ok"}


# --- Watchlist ---

class TestWatchlistEndpoints:
    def test_get_watchlist_returns_default_tickers(self, client: TestClient):
        resp = client.get("/api/watchlist")
        assert resp.status_code == 200
        data = resp.json()
        assert "watchlist" in data
        tickers = [item["ticker"] for item in data["watchlist"]]
        assert "AAPL" in tickers
        assert len(tickers) == 10

    def test_get_watchlist_includes_price_data(self, client: TestClient):
        resp = client.get("/api/watchlist")
        data = resp.json()
        aapl = next(item for item in data["watchlist"] if item["ticker"] == "AAPL")
        assert aapl["price"] == 190.0
        assert "direction" in aapl
        assert "change" in aapl
        assert "change_percent" in aapl

    def test_add_new_ticker(self, client: TestClient, mock_market_source):
        resp = client.post("/api/watchlist", json={"ticker": "PYPL"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["ticker"] == "PYPL"
        mock_market_source.add_ticker.assert_called_once_with("PYPL")

    def test_add_ticker_normalizes_to_uppercase(self, client: TestClient):
        resp = client.post("/api/watchlist", json={"ticker": "pypl"})
        assert resp.status_code == 200
        assert resp.json()["ticker"] == "PYPL"

    def test_add_duplicate_ticker_returns_409(self, client: TestClient):
        resp = client.post("/api/watchlist", json={"ticker": "AAPL"})
        assert resp.status_code == 409

    def test_remove_ticker(self, client: TestClient, mock_market_source):
        resp = client.delete("/api/watchlist/AAPL")
        assert resp.status_code == 200
        data = resp.json()
        assert data["ticker"] == "AAPL"
        assert data["removed"] is True
        mock_market_source.remove_ticker.assert_called_once_with("AAPL")

    def test_remove_nonexistent_ticker_returns_404(self, client: TestClient):
        resp = client.delete("/api/watchlist/ZZZZ")
        assert resp.status_code == 404

    def test_add_empty_ticker_returns_400(self, client: TestClient):
        resp = client.post("/api/watchlist", json={"ticker": "  "})
        assert resp.status_code == 400

    def test_watchlist_item_shape(self, client: TestClient):
        resp = client.get("/api/watchlist")
        item = resp.json()["watchlist"][0]
        required_fields = {"ticker", "price", "previous_price", "direction", "change", "change_percent", "added_at"}
        assert required_fields.issubset(item.keys())


# --- Portfolio response shape ---

class TestPortfolioResponseShape:
    def test_portfolio_response_shape(self, client: TestClient):
        resp = client.get("/api/portfolio")
        assert resp.status_code == 200
        data = resp.json()
        assert "cash_balance" in data
        assert "total_value" in data
        assert "positions" in data
        assert isinstance(data["positions"], list)

    def test_trade_response_shape(self, client: TestClient):
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 1, "side": "buy"}
        )
        assert resp.status_code == 200
        data = resp.json()
        required = {"status", "ticker", "side", "quantity", "price", "total"}
        assert required.issubset(data.keys())

    def test_history_response_shape(self, client: TestClient):
        resp = client.get("/api/portfolio/history")
        assert resp.status_code == 200
        data = resp.json()
        assert "snapshots" in data
        assert isinstance(data["snapshots"], list)
