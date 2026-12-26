import sqlite3
from collections.abc import Iterator
from contextlib import closing, contextmanager
from datetime import date
from typing import NamedTuple

from app.domain.usage import TokenUsage

SCHEMA = """
CREATE TABLE IF NOT EXISTS usage (
    day TEXT NOT NULL,
    user TEXT NOT NULL,
    tickets INTEGER NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    PRIMARY KEY (day, user)
)
"""


class DailyUsage(NamedTuple):
    day: str
    user: str
    tickets: int
    input_tokens: int
    output_tokens: int


class SqliteUsageStore:
    """Adapter: implements the UsageStore port with one SQLite file.

    Holds user names and counts only, never ticket texts.
    """

    def __init__(self, path: str) -> None:
        self._path = path
        with self._connect() as db:
            db.execute(SCHEMA)

    @contextmanager
    def _connect(self) -> Iterator[sqlite3.Connection]:
        # A new connection each time: FastAPI runs requests in different threads.
        # The inner "with" commits, or rolls back on an error. closing() closes.
        with closing(sqlite3.connect(self._path)) as db, db:
            yield db

    def add(self, day: date, user: str, usage: TokenUsage) -> None:
        with self._connect() as db:
            db.execute(
                "INSERT INTO usage VALUES (?, ?, 1, ?, ?) "
                "ON CONFLICT (day, user) DO UPDATE SET "
                "tickets = tickets + 1, "
                "input_tokens = input_tokens + excluded.input_tokens, "
                "output_tokens = output_tokens + excluded.output_tokens",
                (day.isoformat(), user, usage.input_tokens, usage.output_tokens),
            )

    def total(self, day: date) -> int:
        with self._connect() as db:
            row = db.execute(
                "SELECT COALESCE(SUM(input_tokens + output_tokens), 0) FROM usage WHERE day = ?",
                (day.isoformat(),),
            ).fetchone()
        return row[0]

    def since(self, day: date) -> list[DailyUsage]:
        with self._connect() as db:
            rows = db.execute(
                "SELECT day, user, tickets, input_tokens, output_tokens FROM usage "
                "WHERE day >= ? ORDER BY day DESC, input_tokens + output_tokens DESC",
                (day.isoformat(),),
            ).fetchall()
        return [DailyUsage(*row) for row in rows]
