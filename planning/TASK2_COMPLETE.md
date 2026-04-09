# Task #2 Complete — Backend API Engineer

**To:** team-lead  
**From:** Backend API Engineer  
**Status:** Task #2 COMPLETE

## Summary

The complete FastAPI backend has been built per PLAN.md §§6,8. Here is what was delivered:

### New Files Created

- `backend/app/main.py` — FastAPI app with lifespan startup/shutdown, DB init, market data start, portfolio snapshot loop (every 30s), static file serving
- `backend/app/routers/__init__.py`
- `backend/app/routers/health.py` — GET /api/health
- `backend/app/routers/portfolio.py` — GET /api/portfolio, POST /api/portfolio/trade, GET /api/portfolio/history
- `backend/app/routers/watchlist.py` — GET /api/watchlist, POST /api/watchlist, DELETE /api/watchlist/{ticker}
- `backend/app/routers/chat.py` — POST /api/chat with LLM integration (LiteLLM → OpenRouter/Cerebras), LLM_MOCK mode, auto-execution of trades and watchlist changes
- `backend/tests/test_portfolio.py` — 18 unit tests for trade logic (buy/sell, insufficient cash, oversell, position CRUD)
- `backend/tests/test_api.py` — 16 tests for API response shapes, watchlist CRUD, health check

### Updated Files

- `backend/pyproject.toml` — Added `python-dotenv`, `httpx`, `litellm` dependencies

### Action Required

Run the following in `backend/` to update the lockfile and install new dependencies:
```bash
cd backend
uv add python-dotenv httpx litellm
uv run --extra dev pytest -v
```

### Key Design Points

- All API routes use dependency injection (price_cache, market_source passed to router factories — no globals in routers)
- Trade validation: insufficient cash → 400, oversell → 400, no position → 400, unknown ticker → 400
- Portfolio snapshot recorded immediately after each trade + every 30s via background task
- Chat LLM returns structured JSON (LLMResponse Pydantic model), auto-executes trades and watchlist changes
- Circular import avoided — market_source passed to chat router via factory parameter
- Static frontend served from frontend/out/ after all API routes
- DB init at startup (not lazy), reads watchlist from DB to seed market data source
