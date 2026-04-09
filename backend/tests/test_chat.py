"""Unit tests for the chat endpoint: structured output parsing, mock mode, trade validation."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.database import get_connection, init_db
from app.market import PriceCache
from app.routers.chat import (
    LLMResponse,
    TradeAction,
    WatchlistChange,
    _call_llm,
    _execute_trade,
    _execute_watchlist_change,
    create_router,
)

USER_ID = "default"


# --- Fixtures ---


@pytest.fixture
def tmp_db(tmp_path: Path) -> Path:
    return tmp_path / "test.db"


@pytest.fixture(autouse=True)
def patch_db(tmp_db: Path, monkeypatch):
    """Redirect all DB calls to the temp database for isolation."""
    init_db(tmp_db)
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
    app = FastAPI()
    app.include_router(create_router(price_cache), prefix="/api")
    return TestClient(app)


# --- Structured output parsing ---


class TestLLMResponseParsing:
    def test_valid_full_response(self):
        raw = json.dumps(
            {
                "message": "Buy AAPL now.",
                "trades": [{"ticker": "AAPL", "side": "buy", "quantity": 5}],
                "watchlist_changes": [{"ticker": "PYPL", "action": "add"}],
            }
        )
        resp = LLMResponse.model_validate_json(raw)
        assert resp.message == "Buy AAPL now."
        assert len(resp.trades) == 1
        assert resp.trades[0].ticker == "AAPL"
        assert resp.trades[0].side == "buy"
        assert resp.trades[0].quantity == 5.0
        assert resp.watchlist_changes[0].ticker == "PYPL"
        assert resp.watchlist_changes[0].action == "add"

    def test_message_only_response(self):
        raw = json.dumps({"message": "Looking good!"})
        resp = LLMResponse.model_validate_json(raw)
        assert resp.message == "Looking good!"
        assert resp.trades is None
        assert resp.watchlist_changes is None

    def test_empty_arrays(self):
        raw = json.dumps({"message": "Nothing to do.", "trades": [], "watchlist_changes": []})
        resp = LLMResponse.model_validate_json(raw)
        assert resp.trades == []
        assert resp.watchlist_changes == []

    def test_malformed_json_raises(self):
        with pytest.raises(Exception):
            LLMResponse.model_validate_json("{not valid json")

    def test_missing_message_raises(self):
        with pytest.raises(Exception):
            LLMResponse.model_validate_json(json.dumps({"trades": []}))


# --- Mock mode ---


class TestMockMode:
    @pytest.mark.asyncio
    async def test_mock_returns_deterministic_response(self, monkeypatch):
        monkeypatch.setenv("LLM_MOCK", "true")
        result = await _call_llm("Hello", "cash: $10000", [])
        assert result.message == "Portfolio looks balanced. AAPL is your largest position."
        assert result.trades == []
        assert result.watchlist_changes == []

    def test_mock_mode_via_endpoint(self, client: TestClient, monkeypatch):
        monkeypatch.setenv("LLM_MOCK", "true")
        resp = client.post("/api/chat", json={"message": "How is my portfolio?"})
        assert resp.status_code == 200
        data = resp.json()
        assert "Portfolio looks balanced" in data["message"]
        assert data["actions"]["trades"] == []
        assert data["actions"]["watchlist_changes"] == []

    @pytest.mark.asyncio
    async def test_mock_mode_false_does_not_short_circuit(self, monkeypatch):
        monkeypatch.setenv("LLM_MOCK", "false")
        monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
        result = await _call_llm("Hello", "cash: $10000", [])
        # Without API key, should return stub message, not mock
        assert "LLM not configured" in result.message


# --- Trade validation in chat flow ---


class TestTradeValidationInChatFlow:
    @pytest.mark.asyncio
    async def test_buy_success(self, price_cache: PriceCache):
        trade = TradeAction(ticker="AAPL", side="buy", quantity=5)
        result = await _execute_trade(trade, price_cache)
        assert result["success"] is True
        assert result["ticker"] == "AAPL"
        assert result["quantity"] == 5
        assert result["price"] == pytest.approx(190.0)
        assert result["total"] == pytest.approx(950.0)

    @pytest.mark.asyncio
    async def test_buy_insufficient_cash(self, price_cache: PriceCache):
        trade = TradeAction(ticker="AAPL", side="buy", quantity=1000)
        result = await _execute_trade(trade, price_cache)
        assert result["success"] is False
        assert "Insufficient cash" in result["error"]

    @pytest.mark.asyncio
    async def test_sell_no_position(self, price_cache: PriceCache):
        trade = TradeAction(ticker="AAPL", side="sell", quantity=5)
        result = await _execute_trade(trade, price_cache)
        assert result["success"] is False
        assert "No position" in result["error"]

    @pytest.mark.asyncio
    async def test_sell_oversell(self, price_cache: PriceCache):
        # Buy 5 first, then try to sell 20
        buy = TradeAction(ticker="AAPL", side="buy", quantity=5)
        await _execute_trade(buy, price_cache)

        sell = TradeAction(ticker="AAPL", side="sell", quantity=20)
        result = await _execute_trade(sell, price_cache)
        assert result["success"] is False
        assert "Cannot sell" in result["error"]

    @pytest.mark.asyncio
    async def test_sell_full_position(self, price_cache: PriceCache, tmp_db: Path):
        buy = TradeAction(ticker="AAPL", side="buy", quantity=5)
        await _execute_trade(buy, price_cache)

        sell = TradeAction(ticker="AAPL", side="sell", quantity=5)
        result = await _execute_trade(sell, price_cache)
        assert result["success"] is True

        with get_connection(tmp_db) as conn:
            pos = conn.execute(
                "SELECT * FROM positions WHERE user_id=? AND ticker='AAPL'", (USER_ID,)
            ).fetchone()
        assert pos is None

    @pytest.mark.asyncio
    async def test_trade_no_price(self, price_cache: PriceCache):
        trade = TradeAction(ticker="ZZZZ", side="buy", quantity=1)
        result = await _execute_trade(trade, price_cache)
        assert result["success"] is False
        assert "No price available" in result["error"]

    @pytest.mark.asyncio
    async def test_invalid_side(self, price_cache: PriceCache):
        trade = TradeAction(ticker="AAPL", side="hold", quantity=5)
        result = await _execute_trade(trade, price_cache)
        assert result["success"] is False
        assert "Invalid side" in result["error"]

    def test_trade_errors_appended_to_message(self, client: TestClient, monkeypatch):
        """When LLM requests a failing trade, error is appended to the response message."""
        monkeypatch.setenv("LLM_MOCK", "false")

        mock_resp = LLMResponse(
            message="I'll buy 1000 AAPL for you.",
            trades=[TradeAction(ticker="AAPL", side="buy", quantity=1000)],
            watchlist_changes=[],
        )

        with patch("app.routers.chat._call_llm", new=AsyncMock(return_value=mock_resp)):
            resp = client.post("/api/chat", json={"message": "Buy 1000 AAPL"})

        assert resp.status_code == 200
        data = resp.json()
        assert "Insufficient cash" in data["message"]


# --- Watchlist changes in chat flow ---


class TestWatchlistChangesInChatFlow:
    @pytest.mark.asyncio
    async def test_add_ticker(self, price_cache: PriceCache, tmp_db: Path):
        change = WatchlistChange(ticker="PYPL", action="add")
        result = await _execute_watchlist_change(change, price_cache, None)
        assert result["status"] == "added"

        with get_connection(tmp_db) as conn:
            row = conn.execute(
                "SELECT * FROM watchlist WHERE user_id=? AND ticker='PYPL'", (USER_ID,)
            ).fetchone()
        assert row is not None

    @pytest.mark.asyncio
    async def test_add_duplicate_ticker(self, price_cache: PriceCache, tmp_db: Path):
        change = WatchlistChange(ticker="AAPL", action="add")
        result = await _execute_watchlist_change(change, price_cache, None)
        assert result["status"] == "already_on_watchlist"

    @pytest.mark.asyncio
    async def test_remove_ticker(self, price_cache: PriceCache, tmp_db: Path):
        change = WatchlistChange(ticker="AAPL", action="remove")
        result = await _execute_watchlist_change(change, price_cache, None)
        assert result["status"] == "removed"

        with get_connection(tmp_db) as conn:
            row = conn.execute(
                "SELECT * FROM watchlist WHERE user_id=? AND ticker='AAPL'", (USER_ID,)
            ).fetchone()
        assert row is None

    @pytest.mark.asyncio
    async def test_remove_nonexistent_ticker(self, price_cache: PriceCache):
        change = WatchlistChange(ticker="ZZZZ", action="remove")
        result = await _execute_watchlist_change(change, price_cache, None)
        assert result["status"] == "not_found"


# --- Endpoint integration ---


class TestChatEndpoint:
    def test_empty_message_rejected(self, client: TestClient, monkeypatch):
        monkeypatch.setenv("LLM_MOCK", "true")
        resp = client.post("/api/chat", json={"message": "   "})
        assert resp.status_code == 400

    def test_message_persisted_in_db(self, client: TestClient, monkeypatch, tmp_db: Path):
        monkeypatch.setenv("LLM_MOCK", "true")
        client.post("/api/chat", json={"message": "What is my balance?"})

        with get_connection(tmp_db) as conn:
            rows = conn.execute(
                "SELECT role, content FROM chat_messages WHERE user_id=? ORDER BY created_at",
                (USER_ID,),
            ).fetchall()

        assert len(rows) == 2
        assert rows[0]["role"] == "user"
        assert rows[0]["content"] == "What is my balance?"
        assert rows[1]["role"] == "assistant"

    def test_assistant_actions_stored_as_json(self, client: TestClient, monkeypatch, tmp_db: Path):
        monkeypatch.setenv("LLM_MOCK", "true")
        client.post("/api/chat", json={"message": "Analyze my portfolio"})

        with get_connection(tmp_db) as conn:
            row = conn.execute(
                "SELECT actions FROM chat_messages WHERE role='assistant' AND user_id=?",
                (USER_ID,),
            ).fetchone()

        assert row is not None
        actions = json.loads(row["actions"])
        assert "trades" in actions
        assert "watchlist_changes" in actions

    def test_response_shape(self, client: TestClient, monkeypatch):
        monkeypatch.setenv("LLM_MOCK", "true")
        resp = client.post("/api/chat", json={"message": "Hello"})
        assert resp.status_code == 200
        data = resp.json()
        assert "message" in data
        assert "actions" in data
        assert "trades" in data["actions"]
        assert "watchlist_changes" in data["actions"]

    def test_llm_trade_executed_via_endpoint(self, client: TestClient, monkeypatch):
        """When LLM returns a valid trade, it gets executed and reflected in response."""
        monkeypatch.setenv("LLM_MOCK", "false")

        mock_resp = LLMResponse(
            message="Buying 2 shares of AAPL.",
            trades=[TradeAction(ticker="AAPL", side="buy", quantity=2)],
            watchlist_changes=[],
        )

        with patch("app.routers.chat._call_llm", new=AsyncMock(return_value=mock_resp)):
            resp = client.post("/api/chat", json={"message": "Buy 2 AAPL"})

        assert resp.status_code == 200
        data = resp.json()
        assert data["actions"]["trades"][0]["success"] is True
        assert data["actions"]["trades"][0]["ticker"] == "AAPL"
        assert data["actions"]["trades"][0]["quantity"] == 2

    def test_llm_watchlist_add_executed_via_endpoint(self, client: TestClient, monkeypatch, tmp_db: Path):
        monkeypatch.setenv("LLM_MOCK", "false")

        mock_resp = LLMResponse(
            message="Added PYPL to your watchlist.",
            trades=[],
            watchlist_changes=[WatchlistChange(ticker="PYPL", action="add")],
        )

        with patch("app.routers.chat._call_llm", new=AsyncMock(return_value=mock_resp)):
            resp = client.post("/api/chat", json={"message": "Watch PYPL"})

        assert resp.status_code == 200
        data = resp.json()
        assert data["actions"]["watchlist_changes"][0]["status"] == "added"

        with get_connection(tmp_db) as conn:
            row = conn.execute(
                "SELECT * FROM watchlist WHERE user_id=? AND ticker='PYPL'", (USER_ID,)
            ).fetchone()
        assert row is not None
