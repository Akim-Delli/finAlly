"""Unit tests for portfolio trade logic and API endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.database import get_connection, init_db, _apply_schema, _seed_default_data
from app.market import PriceCache
from app.routers.portfolio import create_router


USER_ID = "default"


# --- Fixtures ---

@pytest.fixture
def tmp_db(tmp_path: Path) -> Path:
    return tmp_path / "test.db"


@pytest.fixture(autouse=True)
def patch_db(tmp_db: Path, monkeypatch):
    """Redirect all DB calls to the temp database for isolation."""
    init_db(tmp_db)
    monkeypatch.setenv("DB_PATH", str(tmp_db))
    # Monkey-patch get_db_path so get_connection uses the tmp db
    import app.database as db_module
    monkeypatch.setattr(db_module, "get_db_path", lambda: tmp_db)


@pytest.fixture
def price_cache() -> PriceCache:
    cache = PriceCache()
    cache.update("AAPL", 190.0)
    cache.update("GOOGL", 175.0)
    cache.update("TSLA", 250.0)
    return cache


@pytest.fixture
def client(price_cache: PriceCache):
    from fastapi import FastAPI
    app = FastAPI()
    app.include_router(create_router(price_cache), prefix="/api")
    return TestClient(app)


# --- Portfolio GET ---

class TestGetPortfolio:
    def test_returns_cash_and_empty_positions(self, client: TestClient):
        resp = client.get("/api/portfolio")
        assert resp.status_code == 200
        data = resp.json()
        assert data["cash_balance"] == 10000.0
        assert data["positions"] == []
        assert data["total_value"] == 10000.0

    def test_returns_positions_after_buy(self, client: TestClient, tmp_db: Path):
        now = datetime.now(timezone.utc).isoformat()
        with get_connection(tmp_db) as conn:
            conn.execute(
                "INSERT INTO positions (id, user_id, ticker, quantity, avg_cost, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), USER_ID, "AAPL", 10.0, 180.0, now),
            )
            conn.execute(
                "UPDATE users_profile SET cash_balance=8200.0 WHERE id='default'"
            )
            conn.commit()

        resp = client.get("/api/portfolio")
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["positions"]) == 1
        pos = data["positions"][0]
        assert pos["ticker"] == "AAPL"
        assert pos["quantity"] == 10.0
        assert pos["avg_cost"] == 180.0
        assert pos["current_price"] == 190.0
        assert pos["market_value"] == 1900.0
        assert pos["unrealized_pnl"] == 100.0  # (190-180)*10


# --- Trade POST ---

class TestExecuteTrade:
    def test_buy_success(self, client: TestClient):
        resp = client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 5, "side": "buy"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "executed"
        assert data["ticker"] == "AAPL"
        assert data["side"] == "buy"
        assert data["quantity"] == 5

    def test_buy_reduces_cash(self, client: TestClient, tmp_db: Path):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 10, "side": "buy"})
        with get_connection(tmp_db) as conn:
            row = conn.execute("SELECT cash_balance FROM users_profile WHERE id='default'").fetchone()
        # 10000 - 10 * 190 = 8100
        assert row["cash_balance"] == pytest.approx(8100.0)

    def test_buy_creates_position(self, client: TestClient, tmp_db: Path):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 5, "side": "buy"})
        with get_connection(tmp_db) as conn:
            pos = conn.execute(
                "SELECT quantity, avg_cost FROM positions WHERE user_id='default' AND ticker='AAPL'"
            ).fetchone()
        assert pos is not None
        assert pos["quantity"] == 5.0
        assert pos["avg_cost"] == pytest.approx(190.0)

    def test_buy_updates_existing_position_avg_cost(self, client: TestClient, tmp_db: Path):
        # Buy 10 @ 190, then buy 10 more (still @ 190 in our mock cache)
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 10, "side": "buy"})
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 10, "side": "buy"})
        with get_connection(tmp_db) as conn:
            pos = conn.execute(
                "SELECT quantity FROM positions WHERE user_id='default' AND ticker='AAPL'"
            ).fetchone()
        assert pos["quantity"] == 20.0

    def test_insufficient_cash(self, client: TestClient):
        # Try to buy 100 shares @ 190 = $19,000 > $10,000
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 100, "side": "buy"}
        )
        assert resp.status_code == 400
        assert "Insufficient cash" in resp.json()["detail"]

    def test_sell_success(self, client: TestClient, tmp_db: Path):
        # First buy, then sell
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 10, "side": "buy"})
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 5, "side": "sell"}
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["side"] == "sell"
        assert data["quantity"] == 5

    def test_sell_increases_cash(self, client: TestClient, tmp_db: Path):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 10, "side": "buy"})
        with get_connection(tmp_db) as conn:
            cash_after_buy = conn.execute(
                "SELECT cash_balance FROM users_profile WHERE id='default'"
            ).fetchone()["cash_balance"]

        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 10, "side": "sell"})
        with get_connection(tmp_db) as conn:
            cash_after_sell = conn.execute(
                "SELECT cash_balance FROM users_profile WHERE id='default'"
            ).fetchone()["cash_balance"]

        assert cash_after_sell > cash_after_buy
        assert cash_after_sell == pytest.approx(10000.0)  # Back to starting balance

    def test_sell_closes_position_entirely(self, client: TestClient, tmp_db: Path):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 10, "side": "buy"})
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 10, "side": "sell"})
        with get_connection(tmp_db) as conn:
            pos = conn.execute(
                "SELECT quantity FROM positions WHERE user_id='default' AND ticker='AAPL'"
            ).fetchone()
        assert pos is None  # Position removed

    def test_oversell_rejected(self, client: TestClient):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 5, "side": "buy"})
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 100, "side": "sell"}
        )
        assert resp.status_code == 400
        assert "Cannot sell" in resp.json()["detail"]

    def test_sell_without_position_rejected(self, client: TestClient):
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 5, "side": "sell"}
        )
        assert resp.status_code == 400
        assert "No position" in resp.json()["detail"]

    def test_unknown_ticker_no_price(self, client: TestClient):
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "ZZZZ", "quantity": 1, "side": "buy"}
        )
        assert resp.status_code == 400
        assert "No price available" in resp.json()["detail"]

    def test_trade_recorded_in_trades_table(self, client: TestClient, tmp_db: Path):
        client.post("/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 3, "side": "buy"})
        with get_connection(tmp_db) as conn:
            trade = conn.execute(
                "SELECT * FROM trades WHERE user_id='default' AND ticker='AAPL'"
            ).fetchone()
        assert trade is not None
        assert trade["side"] == "buy"
        assert trade["quantity"] == 3.0
        assert trade["price"] == pytest.approx(190.0)

    def test_invalid_side_rejected(self, client: TestClient):
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 1, "side": "hold"}
        )
        assert resp.status_code == 422  # Pydantic validation error

    def test_zero_quantity_rejected(self, client: TestClient):
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "AAPL", "quantity": 0, "side": "buy"}
        )
        assert resp.status_code == 422

    def test_ticker_normalized_to_uppercase(self, client: TestClient, tmp_db: Path):
        resp = client.post(
            "/api/portfolio/trade", json={"ticker": "aapl", "quantity": 1, "side": "buy"}
        )
        assert resp.status_code == 200
        assert resp.json()["ticker"] == "AAPL"


# --- Portfolio History ---

class TestPortfolioHistory:
    def test_returns_empty_snapshots_initially(self, client: TestClient):
        resp = client.get("/api/portfolio/history")
        assert resp.status_code == 200
        assert resp.json()["snapshots"] == []

    def test_returns_snapshots_if_present(self, client: TestClient, tmp_db: Path):
        now = datetime.now(timezone.utc).isoformat()
        with get_connection(tmp_db) as conn:
            conn.execute(
                "INSERT INTO portfolio_snapshots (id, user_id, total_value, recorded_at) "
                "VALUES (?, ?, ?, ?)",
                (str(uuid.uuid4()), USER_ID, 10500.0, now),
            )
            conn.commit()

        resp = client.get("/api/portfolio/history")
        data = resp.json()
        assert len(data["snapshots"]) == 1
        assert data["snapshots"][0]["total_value"] == 10500.0
