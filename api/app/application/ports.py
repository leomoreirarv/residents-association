from datetime import date
from typing import NamedTuple, Protocol

from app.domain.ticket import TicketClassification
from app.domain.usage import TokenUsage


class ClassifierAnswer(NamedTuple):
    classification: TicketClassification
    usage: TokenUsage


class TicketClassifier(Protocol):
    """Port: anything that can classify a ticket text.

    Raises ClassificationFailed when it cannot.
    """

    def classify(self, text: str) -> ClassifierAnswer: ...


class UsageStore(Protocol):
    """Port: remembers how many tokens each user spent on each day."""

    def add(self, day: date, user: str, usage: TokenUsage) -> None: ...

    def total(self, day: date) -> int: ...

    def total_for(self, day: date, user: str) -> int: ...
