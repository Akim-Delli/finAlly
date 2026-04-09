"""SQLite database initialization and connection management."""

import os
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path

# Default tickers for the watchlist seed
DEFAULT_TICKERS = ["AAPL", "GOOGL", "MSFT", "AMZN", "TSLA", "NVDA", "META", "JPM", "V", "NFLX"]

_SCHEMA_PATH = Path(__file__).parent.parent / "db" / "schema.sql"


def get_db_path() -> Path:
    """Return the database file path from env var or default."""
    raw = os.environ.get("DB_PATH", "db/finally.db")
    path = Path(raw)
    if not path.is_absolute():
        # Resolve relative to project root (two levels up from this file)
        project_root = Path(__file__).parent.parent.parent
        path = project_root / path
    return path


def get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    """Open a SQLite connection with row_factory set to Row."""
    if db_path is None:
        db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def _apply_schema(conn: sqlite3.Connection) -> None:
    """Create all tables from schema.sql if they do not exist."""
    schema_sql = _SCHEMA_PATH.read_text()
    conn.executescript(schema_sql)


def _seed_default_data(conn: sqlite3.Connection) -> None:
    """Insert default user profile and watchlist if they do not exist."""
    now = datetime.now(timezone.utc).isoformat()

    conn.execute(
        "INSERT OR IGNORE INTO users_profile (id, cash_balance, created_at) VALUES (?, ?, ?)",
        ("default", 10000.0, now),
    )

    for ticker in DEFAULT_TICKERS:
        conn.execute(
            "INSERT OR IGNORE INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)",
            (str(uuid.uuid4()), "default", ticker, now),
        )

    conn.commit()


def init_db(db_path: Path | None = None) -> None:
    """Initialize the database: create tables and seed default data.

    Safe to call multiple times — uses IF NOT EXISTS and INSERT OR IGNORE.
    """
    with get_connection(db_path) as conn:
        _apply_schema(conn)
        _seed_default_data(conn)
