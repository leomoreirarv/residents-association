import pytest

from app.application.classify_ticket import ClassifyTicket
from app.domain.errors import ClassificationFailed, InvalidTicketText
from app.domain.ticket import CardType, Priority, Responsible, Sentiment, TicketClassification


class FakeClassifier:
    """Test double for the TicketClassifier port."""

    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error
        self.received: list[str] = []

    def classify(self, text: str) -> TicketClassification:
        self.received.append(text)
        if self.error:
            raise self.error
        return self.result


def a_classification():
    return TicketClassification(
        priority=Priority.LOW,
        summary="Bench in the garden is broken.",
        responsible=Responsible.SECRETARY,
        sentiment=Sentiment.NORMAL,
        card_type=CardType.GENERAL,
        reply="Thank you for your message.",
    )


def test_returns_the_classification_from_the_port():
    expected = a_classification()
    use_case = ClassifyTicket(FakeClassifier(result=expected))

    assert use_case.execute("The bench is broken") == expected


def test_sends_trimmed_text_to_the_port():
    classifier = FakeClassifier(result=a_classification())

    ClassifyTicket(classifier).execute("  The bench is broken \n")

    assert classifier.received == ["The bench is broken"]


@pytest.mark.parametrize("text", ["", "   ", "\n\t"])
def test_blank_text_is_rejected_without_calling_the_port(text):
    classifier = FakeClassifier(result=a_classification())

    with pytest.raises(InvalidTicketText):
        ClassifyTicket(classifier).execute(text)

    assert classifier.received == []


def test_port_errors_are_not_hidden():
    classifier = FakeClassifier(error=ClassificationFailed("model is down"))

    with pytest.raises(ClassificationFailed):
        ClassifyTicket(classifier).execute("The bench is broken")
