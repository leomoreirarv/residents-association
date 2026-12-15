from app.application.ports import TicketClassifier
from app.domain.errors import InvalidTicketText
from app.domain.ticket import TicketClassification


class ClassifyTicket:
    """Use case: classify a free text ticket."""

    def __init__(self, classifier: TicketClassifier) -> None:
        self._classifier = classifier

    def execute(self, text: str) -> TicketClassification:
        cleaned = text.strip()
        if not cleaned:
            raise InvalidTicketText("Ticket text must not be blank.")
        return self._classifier.classify(cleaned)
