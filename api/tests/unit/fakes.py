from collections import defaultdict
from datetime import date

from app.domain.usage import TokenUsage


class InMemoryUsageStore:
    """Test double for the UsageStore port."""

    def __init__(self) -> None:
        self.tokens: dict[tuple[date, str], int] = defaultdict(int)

    def add(self, day: date, user: str, usage: TokenUsage) -> None:
        self.tokens[day, user] += usage.total

    def total(self, day: date) -> int:
        return sum(tokens for (d, _user), tokens in self.tokens.items() if d == day)

    def total_for(self, day: date, user: str) -> int:
        return self.tokens[day, user]
