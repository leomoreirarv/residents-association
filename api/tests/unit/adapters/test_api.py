import logging

import pytest
from fastapi.testclient import TestClient

from app.adapters.api.app import create_app
from app.application.classify_ticket import ClassifyTicket
from app.domain.errors import ClassificationFailed
from app.domain.ticket import CardType, Priority, Responsible, Sentiment, TicketClassification


class StubClassifier:
    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error

    def classify(self, text: str) -> TicketClassification:
        if self.error:
            raise self.error
        return self.result


@pytest.fixture
def classification():
    return TicketClassification(
        priority=Priority.HIGH,
        summary="Water leak in the car park.",
        responsible=Responsible.CHAIR_PERSON,
        sentiment=Sentiment.LOW,
        card_type=CardType.COMPLAINT,
        reply="I am sorry to hear about this experience.",
    )


def client_for(classifier) -> TestClient:
    return TestClient(create_app(ClassifyTicket(classifier)))


def test_post_ticket_returns_the_classification(classification):
    client = client_for(StubClassifier(result=classification))

    response = client.post("/ticket", json={"text": "There is water in the car park"})

    assert response.status_code == 200
    assert response.json() == {
        "ticket_priority": "high",
        "ticket_summary": "Water leak in the car park.",
        "ticket_responsible": "chair_person",
        "ticket_sentiment": "low",
        "ticket_card_type": "complaint",
        "ticket_reply": "I am sorry to hear about this experience.",
    }


@pytest.mark.parametrize("body", [{}, {"text": ""}, {"text": "   "}, {"text": 12}])
def test_invalid_body_returns_422(classification, body):
    client = client_for(StubClassifier(result=classification))

    response = client.post("/ticket", json=body)

    assert response.status_code == 422


def test_classifier_failure_returns_502_without_internal_details():
    client = client_for(StubClassifier(error=ClassificationFailed("secret detail")))

    response = client.post("/ticket", json={"text": "Broken gate"})

    assert response.status_code == 502
    assert "secret detail" not in response.text


def test_get_on_ticket_is_not_allowed(classification):
    client = client_for(StubClassifier(result=classification))

    assert client.get("/ticket").status_code == 405


def test_each_request_is_logged_with_status_and_duration(classification, caplog):
    caplog.set_level(logging.INFO)
    client = client_for(StubClassifier(result=classification))

    client.post("/ticket", json={"text": "Water in the car park"})

    messages = [r.getMessage() for r in caplog.records]
    assert any("POST /ticket" in m and "200" in m and " ms" in m for m in messages)
    assert not any("Water in the car park" in m for m in messages)


def test_failed_request_is_logged_with_its_status(caplog):
    caplog.set_level(logging.INFO)
    client = client_for(StubClassifier(error=ClassificationFailed("boom")))

    client.post("/ticket", json={"text": "Broken gate"})

    assert any("POST /ticket" in r.getMessage() and "502" in r.getMessage() for r in caplog.records)
