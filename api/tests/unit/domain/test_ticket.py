import pytest

from app.domain.errors import InvalidClassification, InvalidTicketText
from app.domain.ticket import (
    SUMMARY_MAX_LENGTH,
    TICKET_MAX_LENGTH,
    CardType,
    Priority,
    Responsible,
    Sentiment,
    TicketClassification,
    clean_ticket_text,
)


def make(**overrides):
    values = {
        "priority": Priority.HIGH,
        "summary": "Water leak in the car park.",
        "sentiment": Sentiment.LOW,
        "card_type": CardType.COMPLAINT,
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
    assert result.sentiment is Sentiment.LOW
    assert result.card_type is CardType.COMPLAINT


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


@pytest.mark.parametrize("text", ["", "   ", "\n\t", "a" * (TICKET_MAX_LENGTH + 1)])
def test_blank_or_too_long_ticket_text_is_rejected(text):
    with pytest.raises(InvalidTicketText):
        clean_ticket_text(text)


def test_ticket_text_is_trimmed_and_can_have_the_full_length():
    longest = "a" * TICKET_MAX_LENGTH

    assert clean_ticket_text(f"  {longest} \n") == longest


def test_classification_is_immutable():
    result = make()

    with pytest.raises(AttributeError):
        result.summary = "Changed"
