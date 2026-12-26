from collections.abc import Callable
from datetime import UTC, datetime

from app.application.classify_ticket import ClassifyTicket
from app.application.ports import TicketStore
from app.domain.errors import InvalidMessage, InvalidStatus, NotAllowed, TicketNotFound
from app.domain.ticket import MESSAGE_MAX_LENGTH, Message, Ticket, TicketStatus
from app.domain.user import User


def now_utc() -> datetime:
    return datetime.now(UTC)


class Tickets:
    """Use cases for saved tickets. All rules about who can see or do what are here.

    The committee sees every ticket. Anybody else sees only their own.
    """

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
        return self._store.all(created_by=None if user.role.is_committee else user.email)

    def open(self, ticket_id: int, user: User) -> tuple[Ticket, list[Message]]:
        ticket = self._store.get(ticket_id)
        # The same error for both cases, so nobody can find out which tickets exist.
        if ticket is None or not ticket.is_visible_to(user):
            raise TicketNotFound("This ticket does not exist.")
        return ticket, self._store.messages(ticket_id)

    def set_status(self, ticket_id: int, status: TicketStatus, user: User) -> None:
        self.open(ticket_id, user)
        if not user.role.is_committee:
            raise NotAllowed("Only the committee can change the status.")
        if status is TicketStatus.NEW:
            raise InvalidStatus("A ticket cannot go back to new.")
        self._store.set_status(ticket_id, status, self._now())

    def reply(self, ticket_id: int, text: str, user: User) -> None:
        self.open(ticket_id, user)
        cleaned = text.strip()
        if not cleaned:
            raise InvalidMessage("The reply must not be blank.")
        if len(cleaned) > MESSAGE_MAX_LENGTH:
            raise InvalidMessage(f"The reply must have at most {MESSAGE_MAX_LENGTH} characters.")
        self._store.add_message(ticket_id, Message(user.email, user.role, cleaned, self._now()))
