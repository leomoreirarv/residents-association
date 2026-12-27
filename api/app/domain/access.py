"""Who may do what with a ticket. Every rule about this is here, and only here.

A person handles a ticket when it was sent to their role. An admin handles every ticket.
Handling gives every right. The sender may only see the ticket and reply on it.
"""

from dataclasses import dataclass
from enum import StrEnum

from app.domain.ticket import Author, Ticket
from app.domain.user import Role, User


class Action(StrEnum):
    SEE = "see"
    REPLY = "reply"
    CHANGE_STATUS = "change_status"
    FORWARD = "forward"


# What the sender may do with a ticket that somebody else handles.
SENDER_ACTIONS = frozenset({Action.SEE, Action.REPLY})


def handles(user: User, ticket: Ticket) -> bool:
    if user.is_admin:
        return True
    # A ticket that is not sorted has no role yet, and none can be sent to "resident".
    return ticket.responsible is not None and ticket.responsible.value == user.role.value


def is_sender(user: User, ticket: Ticket) -> bool:
    return ticket.created_by == user.email


def can(user: User, action: Action, ticket: Ticket) -> bool:
    return handles(user, ticket) or (is_sender(user, ticket) and action in SENDER_ACTIONS)


@dataclass(frozen=True)
class TicketFilter:
    """Tickets from this sender, plus tickets sent to this role."""

    created_by: str
    role: Role


def visible_tickets(user: User) -> TicketFilter | None:
    """The rule for SEE, in a form that the database can use for a list. None means all."""
    return None if user.is_admin else TicketFilter(user.email, user.role)


def sign(user: User, action: Action, ticket: Ticket) -> Author:
    """How the work of this person is signed.

    An admin with the resident role signs as admin, because "Resident" would look like the
    sender. Only a reply on their own ticket is really from a resident.
    """
    as_sender = action is Action.REPLY and is_sender(user, ticket)
    as_admin = user.is_admin and user.role is Role.RESIDENT and not as_sender
    return Author(user.email, user.role, as_admin)
