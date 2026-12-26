from datetime import date, datetime
from typing import NamedTuple, Protocol

from app.domain.ticket import Message, Ticket, TicketClassification, TicketStatus
from app.domain.usage import TokenUsage
from app.domain.user import User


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


class TicketStore(Protocol):
    """Port: saves the tickets and the messages people write on them."""

    def add(
        self, created_by: str, text: str, classification: TicketClassification, now: datetime
    ) -> Ticket: ...

    def get(self, ticket_id: int) -> Ticket | None: ...

    def all(self, created_by: str | None = None) -> list[Ticket]:
        """Newest first. With created_by, only the tickets of that person."""
        ...

    def set_status(self, ticket_id: int, status: TicketStatus, now: datetime) -> None: ...

    def add_message(self, ticket_id: int, message: Message) -> None: ...

    def messages(self, ticket_id: int) -> list[Message]:
        """Oldest first."""
        ...


class MemberStore(Protocol):
    """Port: the people who can log in."""

    def all(self) -> list[User]: ...

    def save(self, user: User) -> None:
        """Adds the person or changes the role. Never changes is_admin."""
        ...

    def remove(self, email: str) -> bool: ...
