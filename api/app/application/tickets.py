from collections.abc import Callable
from datetime import UTC, datetime
from typing import NamedTuple

from app.application.classify_ticket import ClassifyTicket
from app.application.ports import TicketStore
from app.domain.access import Action, can, handles, sign, visible_tickets
from app.domain.errors import InvalidMessage, InvalidStatus, NotAllowed, TicketNotFound
from app.domain.ticket import (
    MESSAGE_MAX_LENGTH,
    Change,
    ChangeKind,
    Message,
    Responsible,
    Ticket,
    TicketStatus,
)
from app.domain.user import User


def now_utc() -> datetime:
    return datetime.now(UTC)


class OpenTicket(NamedTuple):
    ticket: Ticket
    messages: list[Message]
    history: list[Change]


class Tickets:
    """Use cases for saved tickets. The rules about who can do what are in domain/access.py."""

    def __init__(
        self,
        classify: ClassifyTicket,
        store: TicketStore,
        now: Callable[[], datetime] = now_utc,
    ) -> None:
        self._classify = classify
        self._store = store
        self._now = now

    def submit(self, text: str, user: User) -> Ticket:
        """Nothing is saved when the text is not valid or the model fails."""
        classification = self._classify.execute(text, user=user.email)
        return self._store.add(user.email, text.strip(), classification, self._now())

    def visible_to(self, user: User) -> list[Ticket]:
        return self._store.all(visible_tickets(user))

    def open(self, ticket_id: int, user: User) -> OpenTicket:
        ticket = self._visible(ticket_id, user)
        history = self._store.history(ticket_id)
        if not handles(user, ticket):
            # The sender follows the status, but does not learn who the ticket was sent to.
            history = [change for change in history if change.kind is ChangeKind.STATUS]
        return OpenTicket(ticket, self._store.messages(ticket_id), history)

    def set_status(self, ticket_id: int, status: TicketStatus, user: User) -> None:
        ticket = self._visible(ticket_id, user)
        if not can(user, Action.CHANGE_STATUS, ticket):
            raise NotAllowed("You cannot change the status of this ticket.")
        if status is TicketStatus.NEW:
            raise InvalidStatus("A ticket cannot go back to new.")
        author = sign(user, Action.CHANGE_STATUS, ticket)
        self._store.set_status(ticket_id, status, author, self._now())

    def forward(self, ticket_id: int, responsible: Responsible, user: User) -> None:
        """Sends the ticket to another role. After this, the user may not see it any more."""
        ticket = self._visible(ticket_id, user)
        if not can(user, Action.FORWARD, ticket):
            raise NotAllowed("You cannot send this ticket to another role.")
        author = sign(user, Action.FORWARD, ticket)
        self._store.set_responsible(ticket_id, responsible, author, self._now())

    def reply(self, ticket_id: int, text: str, user: User) -> None:
        ticket = self._visible(ticket_id, user)
        # Never fails today: everybody who sees a ticket may reply. It is here so that a new
        # rule in access.py works at once.
        if not can(user, Action.REPLY, ticket):
            raise NotAllowed("You cannot reply on this ticket.")
        cleaned = text.strip()
        if not cleaned:
            raise InvalidMessage("The reply must not be blank.")
        if len(cleaned) > MESSAGE_MAX_LENGTH:
            raise InvalidMessage(f"The reply must have at most {MESSAGE_MAX_LENGTH} characters.")
        author = sign(user, Action.REPLY, ticket)
        self._store.add_message(ticket_id, Message(author, cleaned, self._now()))

    def _visible(self, ticket_id: int, user: User) -> Ticket:
        ticket = self._store.get(ticket_id)
        # The same error for both cases, so nobody can find out which tickets exist.
        if ticket is None or not can(user, Action.SEE, ticket):
            raise TicketNotFound("This ticket does not exist.")
        return ticket
