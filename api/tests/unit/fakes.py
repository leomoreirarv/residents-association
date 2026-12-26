from collections import defaultdict
from dataclasses import replace
from datetime import date, datetime

from app.domain.ticket import Message, Ticket, TicketClassification, TicketStatus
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


class InMemoryTicketStore:
    """Test double for the TicketStore port."""

    def __init__(self) -> None:
        self.tickets: dict[int, Ticket] = {}
        self.sent: dict[int, list[Message]] = defaultdict(list)

    def add(
        self, created_by: str, text: str, classification: TicketClassification, now: datetime
    ) -> Ticket:
        ticket_id = len(self.tickets) + 1
        ticket = Ticket(ticket_id, created_by, text, classification, TicketStatus.NEW, now, now)
        self.tickets[ticket_id] = ticket
        return ticket

    def get(self, ticket_id: int) -> Ticket | None:
        return self.tickets.get(ticket_id)

    def all(self, created_by: str | None = None) -> list[Ticket]:
        newest_first = reversed(self.tickets.values())
        return [t for t in newest_first if created_by in (None, t.created_by)]

    def set_status(self, ticket_id: int, status: TicketStatus, now: datetime) -> None:
        self.tickets[ticket_id] = replace(self.tickets[ticket_id], status=status, updated_at=now)

    def add_message(self, ticket_id: int, message: Message) -> None:
        self.sent[ticket_id].append(message)

    def messages(self, ticket_id: int) -> list[Message]:
        return list(self.sent[ticket_id])
