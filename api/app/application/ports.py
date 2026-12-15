from typing import Protocol

from app.domain.ticket import TicketClassification


class TicketClassifier(Protocol):
    """Port: anything that can classify a ticket text.

    Raises ClassificationFailed when it cannot.
    """

    def classify(self, text: str) -> TicketClassification: ...
