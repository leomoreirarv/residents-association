"""Print the token usage of each user for the last 7 days.

Run with:  python -m app.usage_report
"""

import os
from datetime import timedelta

from app.adapters.usage.sqlite_store import DailyUsage, SqliteUsageStore
from app.application.token_budget import today_utc
from app.config import DEFAULT_DATABASE_PATH


def format_report(rows: list[DailyUsage]) -> str:
    lines = [f"{'day':<12}{'user':<36}{'tickets':>8}{'input':>10}{'output':>10}{'total':>10}"]
    for row in rows:
        total = row.input_tokens + row.output_tokens
        lines.append(
            f"{row.day:<12}{row.user:<36}{row.tickets:>8}"
            f"{row.input_tokens:>10}{row.output_tokens:>10}{total:>10}"
        )
    return "\n".join(lines) if rows else "No usage in the last 7 days."


def main() -> None:
    # Not Settings: the report needs no API key.
    store = SqliteUsageStore(os.environ.get("DATABASE_PATH", DEFAULT_DATABASE_PATH))
    print(format_report(store.since(today_utc() - timedelta(days=6))))


if __name__ == "__main__":
    main()
