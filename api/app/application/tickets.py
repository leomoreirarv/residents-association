from collections.abc import Callable
from datetime import UTC, datetime
from typing import NamedTuple

from app.application.ports import TicketStore
from app.domain.access import Action, can, handles, sign, visible_tickets
from app.domain.errors import (
    InvalidMessage,
    InvalidStatus,
    NotAllowed,
    TicketNotFound,
    TooManyTickets,
)
from app.domain.ticket import (
    MESSAGE_MAX_LENGTH,
    Change,
    ChangeKind,
    Message,
    Responsible,
    Ticket,
    TicketStatus,
    clean_ticket_text,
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
        store: TicketStore,
        daily_limit_per_user: int,
        now: Callable[[], datetime] = now_utc,
    ) -> None:
        self._store = store
        self._daily_limit_per_user = daily_limit_per_user
        self._now = now

    def submit(self, text: str, user: User) -> Ticket:
        """Only saves. The model sorts the ticket later, see SortTickets."""
        cleaned = clean_ticket_text(text)
        now = self._now()
        # A day starts at 00:00 UTC. A few tickets at the same moment can pass together:
        # that is fine, because the limit only has to stop somebody from filling the disk.
        today = now.replace(hour=0, minute=0, second=0, microsecond=0)
        if self._store.count_since(user.email, today) >= self._daily_limit_per_user:
            raise TooManyTickets(
                f"You can send {self._daily_limit_per_user} tickets a day. "
                "Please try again tomorrow."
            )
        return self._store.add(user.email, cleaned, now)

    def visible_to(self, user: User) -> list[Ticket]:
        return self._store.all(visible_tickets(user))

    def open(self, ticket_id: int, user: User) -> OpenTicket:
        ticket = self._visible(ticket_id, user)
        history = self._store.history(ticket_id)
        if not handles(user, ticket):
            # The sender follows the status, but does not learn who the ticket was sent to.
            history = [change for change in history if change.kind is ChangeKind.STATUS]
        return OpenTicket(ticket, self._store.messages(ticket_id), history)

    def change(
        self,
        ticket_id: int,
        user: User,
        status: TicketStatus | None = None,
        responsible: Responsible | None = None,
    ) -> None:
        """A new status, another role, or both. None leaves a value as it is.

        After sending a ticket to another role, the user may not see it any more.
        """
        ticket = self._visible(ticket_id, user)
        if status and not can(user, Action.CHANGE_STATUS, ticket):
            raise NotAllowed("You cannot change the status of this ticket.")
        if responsible and not can(user, Action.FORWARD, ticket):
            raise NotAllowed("You cannot send this ticket to another role.")
        if status is TicketStatus.NEW:
            raise InvalidStatus("A ticket cannot go back to new.")
        # Both changes are signed the same way. Only a reply can be signed as the sender.
        author = sign(user, Action.CHANGE_STATUS, ticket)
        self._store.change(ticket_id, author, self._now(), status, responsible)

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
