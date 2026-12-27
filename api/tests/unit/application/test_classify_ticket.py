import pytest

from app.application.classify_ticket import ClassifyTicket
from app.application.ports import ClassifierAnswer
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed, DailyLimitReached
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
        return ClassifierAnswer(self.result, Responsible.SECRETARY, TokenUsage(900, 100))


def a_classification():
    return TicketClassification(
        priority=Priority.LOW,
        summary="Bench in the garden is broken.",
        sentiment=Sentiment.NORMAL,
        card_type=CardType.GENERAL,
    )


def use_case_for(classifier, store=None, daily_limit=100_000) -> ClassifyTicket:
    return ClassifyTicket(
        classifier,
        TokenBudget(store or InMemoryUsageStore(), daily_limit, daily_limit_per_user=daily_limit),
    )


def test_returns_the_answer_from_the_port():
    expected = a_classification()
    use_case = use_case_for(FakeClassifier(result=expected))

    answer = use_case.execute("The bench is broken", user="ana")

    assert (answer.classification, answer.responsible) == (expected, Responsible.SECRETARY)


def test_port_errors_are_not_hidden():
    classifier = FakeClassifier(error=ClassificationFailed("model is down"))

    with pytest.raises(ClassificationFailed):
        use_case_for(classifier).execute("The bench is broken", user="ana")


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
