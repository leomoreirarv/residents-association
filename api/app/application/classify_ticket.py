from app.application.ports import TicketClassifier
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed, InvalidTicketText
from app.domain.ticket import TICKET_MAX_LENGTH, TicketClassification


class ClassifyTicket:
    """Use case: classify a free text ticket, within the token budget."""

    def __init__(self, classifier: TicketClassifier, budget: TokenBudget) -> None:
        self._classifier = classifier
        self._budget = budget

    def execute(self, text: str, user: str) -> TicketClassification:
        cleaned = text.strip()
        if not cleaned:
            raise InvalidTicketText("Ticket text must not be blank.")
        if len(cleaned) > TICKET_MAX_LENGTH:
            raise InvalidTicketText(
                f"Ticket text must have at most {TICKET_MAX_LENGTH} characters."
            )
        with self._budget.spend(user) as spending:
            try:
                answer = self._classifier.classify(cleaned)
            except ClassificationFailed as error:
                spending.usage = error.usage
                raise
            spending.usage = answer.usage
        return answer.classification
