import pytest

from app.application.classify_ticket import ClassifyTicket
from app.application.ports import ClassifierAnswer
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed, DailyLimitReached, InvalidTicketText
from app.domain.ticket import CardType, Priority, Responsible, Sentiment, TicketClassification
from app.domain.usage import TokenUsage
from tests.unit.fakes import InMemoryUsageStore


class FakeClassifier:
    """Test double for the TicketClassifier port."""

    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error
        self.received: list[str] = []

    def classify(self, text: str) -> ClassifierAnswer:
        self.received.append(text)
        if self.error:
            raise self.error
        return ClassifierAnswer(self.result, TokenUsage(900, 100))


def a_classification():
    return TicketClassification(
        priority=Priority.LOW,
        summary="Bench in the garden is broken.",
        responsible=Responsible.SECRETARY,
        sentiment=Sentiment.NORMAL,
        card_type=CardType.GENERAL,
        reply="Thank you for your message.",
    )


def use_case_for(classifier, store=None, daily_limit=100_000) -> ClassifyTicket:
    return ClassifyTicket(
        classifier,
        TokenBudget(store or InMemoryUsageStore(), daily_limit, daily_limit_per_user=daily_limit),
    )


def test_returns_the_classification_from_the_port():
    expected = a_classification()
    use_case = use_case_for(FakeClassifier(result=expected))

    assert use_case.execute("The bench is broken", user="ana") == expected


def test_sends_trimmed_text_to_the_port():
    classifier = FakeClassifier(result=a_classification())

    use_case_for(classifier).execute("  The bench is broken \n", user="ana")

    assert classifier.received == ["The bench is broken"]


@pytest.mark.parametrize("text", ["", "   ", "\n\t", "a" * 2001])
def test_blank_or_too_long_text_is_rejected_without_calling_the_port(text):
    classifier = FakeClassifier(result=a_classification())

    with pytest.raises(InvalidTicketText):
        use_case_for(classifier).execute(text, user="ana")

    assert classifier.received == []


def test_port_errors_are_not_hidden():
    classifier = FakeClassifier(error=ClassificationFailed("model is down"))

    with pytest.raises(ClassificationFailed):
        use_case_for(classifier).execute("The bench is broken", user="ana")


def test_longest_allowed_text_is_accepted():
    classifier = FakeClassifier(result=a_classification())

    use_case_for(classifier).execute("a" * 2000, user="ana")

    assert len(classifier.received) == 1


def test_records_the_tokens_of_the_user():
    store = InMemoryUsageStore()

    use_case_for(FakeClassifier(result=a_classification()), store).execute("Hi", user="ana")

    assert [(user, tokens) for (_day, user), tokens in store.tokens.items()] == [("ana", 1000)]


def test_a_failed_call_still_counts_its_tokens():
    store = InMemoryUsageStore()
    classifier = FakeClassifier(error=ClassificationFailed("bad", usage=TokenUsage(700, 500)))

    with pytest.raises(ClassificationFailed):
        use_case_for(classifier, store).execute("Hi", user="ana")

    assert sum(store.tokens.values()) == 1200


def test_no_model_call_when_the_daily_limit_is_reached():
    classifier = FakeClassifier(result=a_classification())

    with pytest.raises(DailyLimitReached):
        use_case_for(classifier, daily_limit=1).execute("Hi", user="ana")

    assert classifier.received == []
