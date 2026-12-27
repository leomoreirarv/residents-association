"""Sending a ticket: saved and answered at once, sorted after the answer."""

import logging

import pytest
from fastapi.testclient import TestClient

from app.adapters.api.app import create_app
from app.adapters.api.auth import current_user
from app.adapters.tickets.sqlite_store import SqliteTicketStore
from app.application.classify_ticket import ClassifyTicket
from app.application.ports import ClassifierAnswer
from app.application.sort_tickets import SortTickets
from app.application.tickets import Tickets
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed
from app.domain.ticket import CardType, Priority, Responsible, Sentiment, TicketClassification
from app.domain.usage import TokenUsage
from app.domain.user import Role, User
from tests.unit.fakes import InMemoryUsageStore

RESULT = TicketClassification(
    priority=Priority.HIGH,
    summary="Water leak in the car park.",
    sentiment=Sentiment.LOW,
    card_type=CardType.COMPLAINT,
)
RECEIPT = {
    "id": 1,
    "message": "Thank you. We received your ticket #1 and the committee will review it.",
}


class StubClassifier:
    def __init__(self, error=None):
        self.error = error
        self.calls = 0

    def classify(self, text: str) -> ClassifierAnswer:
        self.calls += 1
        if self.error:
            raise self.error
        return ClassifierAnswer(RESULT, Responsible.CHAIR_PERSON, TokenUsage(900, 100))


@pytest.fixture
def store(tmp_path):
    return SqliteTicketStore(str(tmp_path / "app.db"))


def client_for(store, classifier, daily_tokens=100_000, daily_tickets=100) -> TestClient:
    """A client that is logged in as ana. The login itself is tested in test_api_auth.py."""
    budget = TokenBudget(InMemoryUsageStore(), daily_tokens, daily_limit_per_user=daily_tokens)
    app = create_app(
        Tickets(store, daily_tickets),
        SortTickets(ClassifyTicket(classifier, budget), store),
        members=None,
        sessions=None,
        google_client_id="x",
    )
    app.dependency_overrides[current_user] = lambda: User("ana@example.com", Role.RESIDENT)
    return TestClient(app)


def test_a_ticket_gets_the_fixed_answer_and_is_sorted_afterwards(store):
    response = client_for(store, StubClassifier()).post("/ticket", json={"text": " Water! "})

    assert (response.status_code, response.json()) == (200, RECEIPT)
    ticket = store.get(1)
    assert (ticket.text, ticket.classification) == ("Water!", RESULT)
    assert ticket.responsible is Responsible.CHAIR_PERSON


def test_the_ticket_is_saved_before_the_model_is_called(store):
    seen = []

    class LookingClassifier(StubClassifier):
        def classify(self, text: str) -> ClassifierAnswer:
            seen.append(store.get(1))
            return super().classify(text)

    client_for(store, LookingClassifier()).post("/ticket", json={"text": "Water!"})

    [ticket] = seen
    assert (ticket.text, ticket.responsible, ticket.classification) == ("Water!", None, None)


@pytest.mark.parametrize("error", [ClassificationFailed("secret detail"), RuntimeError("Water!")])
def test_a_model_failure_does_not_reach_the_sender(store, caplog, error):
    caplog.set_level(logging.INFO)

    response = client_for(store, StubClassifier(error)).post("/ticket", json={"text": "Water!"})

    assert (response.status_code, response.json()) == (200, RECEIPT)
    assert store.get(1).classification is None
    assert "Water!" not in caplog.text


def test_the_token_limit_does_not_stop_a_ticket(store):
    classifier = StubClassifier()

    response = client_for(store, classifier, daily_tokens=1).post(
        "/ticket", json={"text": "Water!"}
    )

    assert (response.status_code, response.json()) == (200, RECEIPT)
    assert store.get(1).classification is None
    assert classifier.calls == 0
    assert store.waiting(max_attempts=3) == []  # an admin picks the role


def test_too_many_tickets_in_a_day_return_429_with_a_code_for_the_spa(store):
    client = client_for(store, StubClassifier(), daily_tickets=2)
    for _ in range(2):
        assert client.post("/ticket", json={"text": "Water!"}).status_code == 200

    response = client.post("/ticket", json={"text": "Water!"})

    assert response.status_code == 429
    assert response.json() == {
        "detail": "You can send 2 tickets a day. Please try again tomorrow.",
        "code": "daily_limit",
    }
    assert len(store.all()) == 2


@pytest.mark.parametrize(
    "body", [{}, {"text": ""}, {"text": "   "}, {"text": 12}, {"text": "a" * 2001}]
)
def test_an_invalid_ticket_returns_422_and_is_not_saved(store, body):
    assert client_for(store, StubClassifier()).post("/ticket", json=body).status_code == 422
    assert store.all() == []


def test_get_on_ticket_is_not_allowed(store):
    assert client_for(store, StubClassifier()).get("/ticket").status_code == 405


def test_each_request_is_logged_with_status_and_duration(store, caplog):
    caplog.set_level(logging.INFO)

    client_for(store, StubClassifier()).post("/ticket", json={"text": "Water in the car park"})

    messages = [r.getMessage() for r in caplog.records]
    assert any("POST /ticket" in m and "200" in m and " ms" in m for m in messages)
    assert not any("Water in the car park" in m for m in messages)


def test_a_crash_answers_500_and_logs_the_place_but_not_the_message(store, caplog, monkeypatch):
    def crash(*_args):
        raise RuntimeError("Water in flat 4")

    monkeypatch.setattr(store, "add", crash)

    response = client_for(store, StubClassifier()).post("/ticket", json={"text": "Hi"})

    assert (response.status_code, response.json()) == (500, {"detail": "Something went wrong."})
    assert "POST /ticket crashed: RuntimeError at " in caplog.text
    assert "crash" in caplog.text and "submit" in caplog.text
    assert "Water in flat 4" not in caplog.text
