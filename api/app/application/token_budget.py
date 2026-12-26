import logging
from collections import Counter
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import UTC, date, datetime
from threading import Lock

from app.application.ports import UsageStore
from app.domain.errors import DailyLimitReached
from app.domain.usage import TokenUsage

logger = logging.getLogger(__name__)

# Held back while a ticket is with the model, because its real cost is not known yet.
# Without this, many tickets sent at the same moment could all pass the check.
RESERVED_PER_TICKET = 3000

WARN_AT = 0.8


def today_utc() -> date:
    return datetime.now(UTC).date()


class Spending:
    """Filled in by the caller once the real cost of the ticket is known."""

    def __init__(self) -> None:
        self.usage = TokenUsage()


class TokenBudget:
    """Stops model calls when the tokens for today are used up. A day starts at 00:00 UTC.

    Reservations live in memory, so this is correct for one API process.
    """

    def __init__(
        self,
        store: UsageStore,
        daily_limit: int,
        daily_limit_per_user: int,
        today: Callable[[], date] = today_utc,
    ) -> None:
        self._store = store
        self._daily_limit = daily_limit
        self._daily_limit_per_user = daily_limit_per_user
        self._today = today
        self._lock = Lock()
        self._in_flight: Counter[str] = Counter()  # tickets with the model, by user

    @contextmanager
    def spend(self, user: str) -> Iterator[Spending]:
        """Raises DailyLimitReached before the block runs, or records its usage after it."""
        day = self._today()
        with self._lock:
            self._check(day, user)
            self._in_flight[user] += 1
        spending = Spending()
        try:
            yield spending
        finally:
            with self._lock:
                self._in_flight[user] -= 1
                self._store.add(day, user, spending.usage)
                total = self._store.total(day)
            self._report(spending.usage, total)

    def _check(self, day: date, user: str) -> None:
        # +1 is the ticket that is asking.
        own = (self._in_flight[user] + 1) * RESERVED_PER_TICKET
        if self._store.total_for(day, user) + own > self._daily_limit_per_user:
            logger.warning("Daily token limit of one person reached: rejected a ticket")
            raise DailyLimitReached("You reached your daily limit. Please try again tomorrow.")
        everyone = (self._in_flight.total() + 1) * RESERVED_PER_TICKET
        if self._store.total(day) + everyone > self._daily_limit:
            logger.warning("Daily token limit of everybody reached: rejected a ticket")
            raise DailyLimitReached("The daily limit is reached. Please try again tomorrow.")

    def _report(self, usage: TokenUsage, total: int) -> None:
        # No user here: it is an email address. The usage report shows who used what.
        level = logging.WARNING if total >= WARN_AT * self._daily_limit else logging.INFO
        logger.log(
            level,
            "Token usage: input=%d, output=%d, today=%d of %d",
            usage.input_tokens,
            usage.output_tokens,
            total,
            self._daily_limit,
        )
