from datetime import date

import pytest

from app import usage_report
from app.adapters.usage.sqlite_store import DailyUsage, SqliteUsageStore
from app.domain.usage import TokenUsage

MONDAY = date(2026, 12, 21)
TUESDAY = date(2026, 12, 22)


@pytest.fixture
def path(tmp_path):
    return str(tmp_path / "app.db")


def test_adds_up_all_users_of_one_day(path):
    store = SqliteUsageStore(path)
    store.add(MONDAY, "ana", TokenUsage(100, 10))
    store.add(MONDAY, "ben", TokenUsage(200, 20))
    store.add(TUESDAY, "ana", TokenUsage(400, 40))

    assert store.total(MONDAY) == 330
    assert store.total(date(2026, 1, 1)) == 0
    assert store.total_for(MONDAY, "ben") == 220
    assert store.total_for(MONDAY, "cleo") == 0


def test_counts_survive_a_restart(path):
    SqliteUsageStore(path).add(MONDAY, "ana", TokenUsage(100, 10))

    assert SqliteUsageStore(path).total(MONDAY) == 110


def test_lists_usage_by_day_and_user(path):
    store = SqliteUsageStore(path)
    store.add(MONDAY, "ana", TokenUsage(100, 10))
    store.add(TUESDAY, "ana", TokenUsage(1, 1))
    store.add(TUESDAY, "ben", TokenUsage(5, 5))
    store.add(TUESDAY, "ben", TokenUsage(5, 5))

    assert store.since(TUESDAY) == [
        DailyUsage("2026-12-22", "ben", 2, 10, 10),
        DailyUsage("2026-12-22", "ana", 1, 1, 1),
    ]


def test_report_prints_each_user(path, monkeypatch, capsys):
    SqliteUsageStore(path).add(TUESDAY, "ana", TokenUsage(100, 10))
    monkeypatch.setenv("DATABASE_PATH", path)
    monkeypatch.setattr(usage_report, "today_utc", lambda: TUESDAY)

    usage_report.main()

    assert "ana" in capsys.readouterr().out
