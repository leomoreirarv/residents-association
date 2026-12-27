import logging

from app.application.classify_ticket import ClassifyTicket
from app.application.ports import TicketStore
from app.domain.errors import ClassificationFailed, DailyLimitReached

logger = logging.getLogger(__name__)

# An attempt counts when it starts. So a ticket that stops the app each time is left alone
# after three starts, and cannot spend tokens forever.
MAX_ATTEMPTS = 3


class SortTickets:
    """Use case: the model sorts tickets that are already saved and answered.

    A ticket waits until an attempt ends, well or badly. If the app stops before that, the
    ticket still waits, and the next start tries again.
    """

    def __init__(self, classify: ClassifyTicket, store: TicketStore) -> None:
        self._classify = classify
        self._store = store

    def sort(self, ticket_id: int) -> None:
        ticket = self._store.start_sorting(ticket_id, MAX_ATTEMPTS)
        if ticket is None:
            return
        try:
            answer = self._classify.execute(ticket.text, user=ticket.created_by)
        except (ClassificationFailed, DailyLimitReached) as error:
            # Not tried again. The ticket stays "Not sorted", and an admin picks the role.
            logger.warning("Ticket %d is not sorted: %s", ticket_id, type(error).__name__)
            self._store.stop_sorting(ticket_id)
            return
        self._store.save_sorting(ticket_id, answer.classification, answer.responsible)

    def waiting(self) -> list[int]:
        return self._store.waiting(MAX_ATTEMPTS)

    def sort_all(self, ticket_ids: list[int]) -> None:
        """One after the other. A crash on one ticket does not stop the next ones."""
        for ticket_id in ticket_ids:
            try:
                self.sort(ticket_id)
            except Exception as error:
                # Only the type: the message could hold a part of the ticket.
                logger.error("Sorting ticket %d crashed: %s", ticket_id, type(error).__name__)
