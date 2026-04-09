"""Unit tests for the database initialization module."""

import sqlite3
from pathlib import Path

import pytest

from app.database import DEFAULT_TICKERS, _apply_schema, _seed_default_data, get_connection, init_db


@pytest.fixture
def tmp_db(tmp_path: Path) -> Path:
    """Return a path to a temporary SQLite database."""
    return tmp_path / "test.db"


@pytest.fixture
def seeded_conn(tmp_db: Path):
    """Return a connection to a fully initialized in-memory-like test database."""
    conn = get_connection(tmp_db)
    _apply_schema(conn)
    _seed_default_data(conn)
    yield conn
    conn.close()


class TestSchemaCreation:
    def test_all_tables_created(self, tmp_db: Path):
        conn = get_connection(tmp_db)
        _apply_schema(conn)

        cursor = conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
        tables = {row["name"] for row in cursor.fetchall()}
        expected = {
            "users_profile",
            "watchlist",
            "positions",
            "trades",
            "portfolio_snapshots",
            "chat_messages",
        }
        assert expected.issubset(tables)
        conn.close()

    def test_idempotent_schema(self, tmp_db: Path):
        """Calling _apply_schema twice does not raise."""
        conn = get_connection(tmp_db)
        _apply_schema(conn)
        _apply_schema(conn)
        conn.close()


class TestSeedData:
    def test_default_user_profile_created(self, seeded_conn: sqlite3.Connection):
        row = seeded_conn.execute(
            "SELECT * FROM users_profile WHERE id = 'default'"
        ).fetchone()
        assert row is not None
        assert row["cash_balance"] == 10000.0

    def test_default_watchlist_has_ten_tickers(self, seeded_conn: sqlite3.Connection):
        rows = seeded_conn.execute(
            "SELECT ticker FROM watchlist WHERE user_id = 'default'"
        ).fetchall()
        tickers = {row["ticker"] for row in rows}
        assert tickers == set(DEFAULT_TICKERS)
        assert len(tickers) == 10

    def test_seed_idempotent(self, seeded_conn: sqlite3.Connection):
        """Calling _seed_default_data twice does not duplicate rows."""
        _seed_default_data(seeded_conn)
        count = seeded_conn.execute(
            "SELECT COUNT(*) as n FROM users_profile WHERE id = 'default'"
        ).fetchone()["n"]
        assert count == 1

        wl_count = seeded_conn.execute(
            "SELECT COUNT(*) as n FROM watchlist WHERE user_id = 'default'"
        ).fetchone()["n"]
        assert wl_count == 10


class TestInitDb:
    def test_init_db_creates_and_seeds(self, tmp_db: Path):
        init_db(tmp_db)

        conn = get_connection(tmp_db)
        user = conn.execute("SELECT * FROM users_profile WHERE id = 'default'").fetchone()
        assert user is not None
        assert user["cash_balance"] == 10000.0

        wl = conn.execute("SELECT COUNT(*) as n FROM watchlist").fetchone()["n"]
        assert wl == 10
        conn.close()

    def test_init_db_idempotent(self, tmp_db: Path):
        """init_db can be called multiple times without error or data duplication."""
        init_db(tmp_db)
        init_db(tmp_db)

        conn = get_connection(tmp_db)
        count = conn.execute("SELECT COUNT(*) as n FROM users_profile").fetchone()["n"]
        assert count == 1
        conn.close()


class TestTableConstraints:
    def test_watchlist_unique_user_ticker(self, seeded_conn: sqlite3.Connection):
        import uuid
        from datetime import datetime, timezone

        now = datetime.now(timezone.utc).isoformat()
        with pytest.raises(sqlite3.IntegrityError):
            seeded_conn.execute(
                "INSERT INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
                (str(uuid.uuid4()), "default", "AAPL", now),
            )

    def test_trades_side_check_constraint(self, seeded_conn: sqlite3.Connection):
        import uuid
        from datetime import datetime, timezone

        now = datetime.now(timezone.utc).isoformat()
        with pytest.raises(sqlite3.IntegrityError):
            seeded_conn.execute(
                "INSERT INTO trades (id, user_id, ticker, side, quantity, price, executed_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), "default", "AAPL", "hold", 1.0, 100.0, now),
            )

    def test_chat_messages_role_check_constraint(self, seeded_conn: sqlite3.Connection):
        import uuid
        from datetime import datetime, timezone

        now = datetime.now(timezone.utc).isoformat()
        with pytest.raises(sqlite3.IntegrityError):
            seeded_conn.execute(
                "INSERT INTO chat_messages (id, user_id, role, content, created_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (str(uuid.uuid4()), "default", "system", "hello", now),
            )
