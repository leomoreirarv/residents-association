import pytest

from app.domain.errors import InvalidClassification
from app.domain.ticket import (
    REPLY_MAX_LENGTH,
    SUMMARY_MAX_LENGTH,
    CardType,
    Priority,
    Responsible,
    Sentiment,
    TicketClassification,
)


def make(**overrides):
    values = {
        "priority": Priority.HIGH,
        "summary": "Water leak in the car park.",
        "responsible": Responsible.CHAIR_PERSON,
        "sentiment": Sentiment.LOW,
        "card_type": CardType.COMPLAINT,
        "reply": "I am sorry to hear about this experience.",
    }
    values.update(overrides)
    return TicketClassification(**values)


def test_priority_values():
    assert [p.value for p in Priority] == ["high", "medium", "low"]


def test_responsible_values():
    assert [r.value for r in Responsible] == ["chair_person", "treasurer", "secretary"]


def test_sentiment_values():
    assert [s.value for s in Sentiment] == ["low", "normal", "high"]


def test_card_type_values():
    assert [c.value for c in CardType] == ["urgent", "question", "complaint", "general"]


def test_valid_classification_keeps_its_values():
    result = make()

    assert result.priority is Priority.HIGH
    assert result.summary == "Water leak in the car park."
    assert result.responsible is Responsible.CHAIR_PERSON
    assert result.sentiment is Sentiment.LOW
    assert result.card_type is CardType.COMPLAINT
    assert result.reply == "I am sorry to hear about this experience."


def test_summary_of_exactly_max_length_is_valid():
    result = make(summary="a" * SUMMARY_MAX_LENGTH)

    assert len(result.summary) == SUMMARY_MAX_LENGTH


def test_summary_longer_than_max_length_is_rejected():
    with pytest.raises(InvalidClassification):
        make(summary="a" * (SUMMARY_MAX_LENGTH + 1))


@pytest.mark.parametrize("summary", ["", "   ", "\n"])
def test_blank_summary_is_rejected(summary):
    with pytest.raises(InvalidClassification):
        make(summary=summary)


def test_reply_of_exactly_max_length_is_valid():
    result = make(reply="a" * REPLY_MAX_LENGTH)

    assert len(result.reply) == REPLY_MAX_LENGTH


def test_reply_longer_than_max_length_is_rejected():
    with pytest.raises(InvalidClassification):
        make(reply="a" * (REPLY_MAX_LENGTH + 1))


@pytest.mark.parametrize("reply", ["", "   ", "\n"])
def test_blank_reply_is_rejected(reply):
    with pytest.raises(InvalidClassification):
        make(reply=reply)


def test_classification_is_immutable():
    result = make()

    with pytest.raises(AttributeError):
        result.summary = "Changed"
