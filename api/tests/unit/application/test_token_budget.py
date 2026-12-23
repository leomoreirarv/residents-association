import logging
from datetime import date

import pytest

from app.application.token_budget import RESERVED_PER_TICKET, TokenBudget
from app.domain.errors import DailyLimitReached
from app.domain.usage import TokenUsage
from tests.unit.fakes import InMemoryUsageStore

MONDAY = date(2026, 12, 21)
TUESDAY = date(2026, 12, 22)


def budget_of(everybody: int, per_user: int = 1_000_000, today=lambda: MONDAY) -> TokenBudget:
    return TokenBudget(InMemoryUsageStore(), everybody, per_user, today)


def spend(budget: TokenBudget, tokens: int, user: str = "ana") -> None:
    with budget.spend(user) as spending:
        spending.usage = TokenUsage(input_tokens=tokens)


def test_rejects_when_the_day_has_no_room_for_one_more_ticket():
    budget = budget_of(RESERVED_PER_TICKET + 1000)
    spend(budget, 1000)
    spend(budget, 1)

    with pytest.raises(DailyLimitReached):
        spend(budget, 1)


def test_the_limit_starts_again_the_next_day():
    day = MONDAY
    budget = budget_of(RESERVED_PER_TICKET, today=lambda: day)
    spend(budget, RESERVED_PER_TICKET)
    with pytest.raises(DailyLimitReached):
        spend(budget, 1)

    day = TUESDAY

    spend(budget, 1)


def test_tickets_at_the_same_time_cannot_pass_the_limit_together():
    budget = budget_of(RESERVED_PER_TICKET * 2 - 1)

    with budget.spend("ana"):
        with pytest.raises(DailyLimitReached):
            spend(budget, 1)

    # The first one is done and was cheap, so there is room again.
    spend(budget, 1)


def test_a_crash_releases_the_reservation():
    budget = budget_of(RESERVED_PER_TICKET)

    with pytest.raises(RuntimeError):
        with budget.spend("ana"):
            raise RuntimeError("boom")

    spend(budget, 1)


def test_logs_usage_and_warns_from_80_percent(caplog):
    caplog.set_level(logging.INFO)
    budget = budget_of(10_000)

    spend(budget, 5000)
    spend(budget, 3000)

    levels = [r.levelno for r in caplog.records if "Token usage" in r.getMessage()]
    assert levels == [logging.INFO, logging.WARNING]
    assert "today=8000 of 10000" in caplog.text


def test_one_user_at_the_limit_does_not_block_the_others():
    budget = budget_of(1_000_000, per_user=RESERVED_PER_TICKET)
    spend(budget, 1, user="ana")

    with pytest.raises(DailyLimitReached, match="your daily limit"):
        spend(budget, 1, user="ana")

    spend(budget, 1, user="ben")


def test_one_user_cannot_pass_the_limit_with_parallel_tickets():
    budget = budget_of(1_000_000, per_user=RESERVED_PER_TICKET)

    with budget.spend("ana"):
        with pytest.raises(DailyLimitReached):
            spend(budget, 1, user="ana")


def test_the_limit_for_everybody_adds_up_all_users():
    budget = budget_of(RESERVED_PER_TICKET + 1000)
    spend(budget, 1000, user="ana")
    spend(budget, 1, user="ben")

    with pytest.raises(DailyLimitReached, match="The daily limit"):
        spend(budget, 1, user="cleo")
