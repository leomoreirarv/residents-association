from collections import defaultdict
from dataclasses import replace
from datetime import date, datetime

from app.domain.access import TicketFilter
from app.domain.ticket import (
    Author,
    Change,
    ChangeKind,
    Message,
    Responsible,
    Ticket,
    TicketClassification,
    TicketStatus,
)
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
        self.changes: dict[int, list[Change]] = defaultdict(list)

    def add(
        self, created_by: str, text: str, classification: TicketClassification, now: datetime
    ) -> Ticket:
        ticket_id = len(self.tickets) + 1
        ticket = Ticket(ticket_id, created_by, text, classification, TicketStatus.NEW, now, now)
        self.tickets[ticket_id] = ticket
        return ticket

    def get(self, ticket_id: int) -> Ticket | None:
        return self.tickets.get(ticket_id)

    def all(self, only: TicketFilter | None = None) -> list[Ticket]:
        return [
            ticket
            for ticket in reversed(self.tickets.values())
            if only is None
            or ticket.created_by == only.created_by
            or ticket.classification.responsible.value == only.role.value
        ]

    def set_status(
        self, ticket_id: int, status: TicketStatus, author: Author, now: datetime
    ) -> None:
        ticket = self.tickets[ticket_id]
        if ticket.status is status:
            return
        self.tickets[ticket_id] = replace(ticket, status=status, updated_at=now)
        change = Change(author, ChangeKind.STATUS, ticket.status, status, now)
        self.changes[ticket_id].append(change)

    def set_responsible(
        self, ticket_id: int, responsible: Responsible, author: Author, now: datetime
    ) -> None:
        ticket = self.tickets[ticket_id]
        old = ticket.classification.responsible
        if old is responsible:
            return
        classification = replace(ticket.classification, responsible=responsible)
        self.tickets[ticket_id] = replace(ticket, classification=classification)
        change = Change(author, ChangeKind.RESPONSIBLE, old, responsible, now)
        self.changes[ticket_id].append(change)

    def history(self, ticket_id: int) -> list[Change]:
        return list(self.changes[ticket_id])

    def add_message(self, ticket_id: int, message: Message) -> None:
        self.sent[ticket_id].append(message)

    def messages(self, ticket_id: int) -> list[Message]:
        return list(self.sent[ticket_id])
