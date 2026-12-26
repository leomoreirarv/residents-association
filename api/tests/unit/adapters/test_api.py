import logging

import pytest
from fastapi.testclient import TestClient

from app.adapters.api.app import create_app
from app.adapters.api.auth import current_user
from app.application.classify_ticket import ClassifyTicket
from app.application.ports import ClassifierAnswer
from app.application.tickets import Tickets
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed
from app.domain.ticket import CardType, Priority, Responsible, Sentiment, TicketClassification
from app.domain.usage import TokenUsage
from app.domain.user import Role, User
from tests.unit.fakes import InMemoryTicketStore, InMemoryUsageStore


class StubClassifier:
    def __init__(self, result=None, error=None):
        self.result = result
        self.error = error

    def classify(self, text: str) -> ClassifierAnswer:
        if self.error:
            raise self.error
        return ClassifierAnswer(self.result, TokenUsage(900, 100))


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


def client_for(classifier, daily_limit=100_000) -> TestClient:
    """A client that is logged in as ana. The login itself is tested in test_api_auth.py."""
    budget = TokenBudget(InMemoryUsageStore(), daily_limit, daily_limit_per_user=daily_limit)
    tickets = Tickets(ClassifyTicket(classifier, budget), InMemoryTicketStore())
    app = create_app(tickets, members=None, sessions=None, google_client_id="x")
    app.dependency_overrides[current_user] = lambda: User("ana@example.com", Role.RESIDENT)
    return TestClient(app)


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


@pytest.mark.parametrize(
    "body", [{}, {"text": ""}, {"text": "   "}, {"text": 12}, {"text": "a" * 2001}]
)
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


def test_daily_limit_returns_429_with_a_code_for_the_spa(classification):
    client = client_for(StubClassifier(result=classification), daily_limit=1)

    response = client.post("/ticket", json={"text": "Broken gate"})

    assert response.status_code == 429
    assert response.json()["code"] == "daily_limit"
