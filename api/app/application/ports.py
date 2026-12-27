from datetime import date, datetime
from typing import NamedTuple, Protocol

from app.domain.access import TicketFilter
from app.domain.ticket import (
    Author,
    Change,
    Message,
    Responsible,
    Ticket,
    TicketClassification,
    TicketStatus,
)
from app.domain.usage import TokenUsage
from app.domain.user import User


class ClassifierAnswer(NamedTuple):
    classification: TicketClassification
    responsible: Responsible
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
    """Port: saves the tickets, the messages people write on them, and their history."""

    def add(self, created_by: str, text: str, now: datetime) -> Ticket:
        """The new ticket has no role and no classification, and waits for sorting."""
        ...

    def count_since(self, created_by: str, start: datetime) -> int:
        """How many tickets this person sent since then."""
        ...

    def waiting(self, max_attempts: int) -> list[int]:
        """Ids of the tickets that wait for sorting and had fewer attempts, oldest first."""
        ...

    def start_sorting(self, ticket_id: int, max_attempts: int) -> Ticket | None:
        """Counts one attempt. None when the ticket does not wait, or had all its attempts."""
        ...

    def save_sorting(
        self, ticket_id: int, classification: TicketClassification, responsible: Responsible
    ) -> None:
        """Keeps the role when an admin was faster. Leaves updated_at as it is."""
        ...

    def stop_sorting(self, ticket_id: int) -> None:
        """The ticket does not wait any more, and stays without a classification."""
        ...

    def get(self, ticket_id: int) -> Ticket | None: ...

    def all(self, only: TicketFilter | None = None) -> list[Ticket]:
        """Newest first. Without a filter, every ticket."""
        ...

    def set_status(
        self, ticket_id: int, status: TicketStatus, author: Author, now: datetime
    ) -> None:
        """Also adds the change to the history. Does nothing when the status is the same."""
        ...

    def set_responsible(
        self, ticket_id: int, responsible: Responsible, author: Author, now: datetime
    ) -> None:
        """Like set_status, but leaves updated_at as it is."""
        ...

    def history(self, ticket_id: int) -> list[Change]:
        """Oldest first."""
        ...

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
