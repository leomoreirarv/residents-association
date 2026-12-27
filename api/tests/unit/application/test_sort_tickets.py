"""Sorting after the answer: crashes, restarts, failures and a late answer of the model."""

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from app.adapters.api.app import create_app
from app.adapters.tickets.sqlite_store import SqliteTicketStore
from app.application.classify_ticket import ClassifyTicket
from app.application.ports import ClassifierAnswer
from app.application.sort_tickets import MAX_ATTEMPTS, SortTickets
from app.application.tickets import Tickets
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed, TooManyTickets
from app.domain.ticket import (
    Author,
    CardType,
    Priority,
    Responsible,
    Sentiment,
    TicketClassification,
)
from app.domain.usage import TokenUsage
from app.domain.user import Role, User
from tests.unit.fakes import InMemoryUsageStore

NOW = datetime(2026, 12, 27, 10, 0, tzinfo=UTC)
ADMIN = Author("ida@example.com", Role.RESIDENT, as_admin=True)
RESULT = TicketClassification(
    priority=Priority.HIGH,
    summary="Water leak.",
    sentiment=Sentiment.LOW,
    card_type=CardType.URGENT,
)


class Stopped(BaseException):
    """Stands in for a process that is killed: nothing in the app catches it."""


class FakeModel:
    def __init__(self):
        self.calls = []
        self.during_call = lambda: None

    def classify(self, text: str) -> ClassifierAnswer:
        self.calls.append(text)
        self.during_call()
        return ClassifierAnswer(RESULT, Responsible.TREASURER, TokenUsage(1, 1))

    def fails_with(self, error: BaseException) -> None:
        def fail():
            raise error

        self.during_call = fail


@pytest.fixture
def model():
    return FakeModel()


@pytest.fixture
def store(tmp_path):
    return SqliteTicketStore(str(tmp_path / "app.db"))


@pytest.fixture
def sorting(model, store):
    budget = TokenBudget(InMemoryUsageStore(), 100_000, daily_limit_per_user=100_000)
    return SortTickets(ClassifyTicket(model, budget), store)


def test_a_sorted_ticket_does_not_wait_any_more(store, sorting, model):
    ticket = store.add("ben@example.com", "Water!", NOW)
    assert sorting.waiting() == [ticket.id]

    sorting.sort(ticket.id)
    sorting.sort(ticket.id)

    assert store.get(ticket.id).classification == RESULT
    assert sorting.waiting() == []
    assert model.calls == ["Water!"]


def test_sorting_does_not_change_the_time_that_the_sender_sees(store, sorting):
    ticket = store.add("ben@example.com", "Water!", NOW)

    sorting.sort(ticket.id)

    assert store.get(ticket.id).updated_at == NOW


def test_a_stopped_app_continues_at_the_next_start(store, sorting, model):
    never_tried = store.add("ben@example.com", "One", NOW)
    interrupted = store.add("ben@example.com", "Two", NOW)
    model.fails_with(Stopped())
    with pytest.raises(Stopped):
        sorting.sort(interrupted.id)

    model.during_call = lambda: None
    assert sorting.waiting() == [never_tried.id, interrupted.id]
    sorting.sort_all(sorting.waiting())

    assert [ticket.classification for ticket in store.all()] == [RESULT, RESULT]
    assert [ticket.id for ticket in store.all()] == [interrupted.id, never_tried.id]


def test_a_ticket_that_always_stops_the_app_is_left_alone(store, sorting, model):
    ticket = store.add("ben@example.com", "Bad", NOW)
    model.fails_with(Stopped())
    for _ in range(MAX_ATTEMPTS):
        assert sorting.waiting() == [ticket.id]
        with pytest.raises(Stopped):
            sorting.sort(ticket.id)

    assert sorting.waiting() == []
    sorting.sort(ticket.id)

    assert len(model.calls) == MAX_ATTEMPTS
    assert store.get(ticket.id).text == "Bad"


def test_a_failed_ticket_is_not_tried_again(store, sorting, model):
    ticket = store.add("ben@example.com", "Water!", NOW)
    model.fails_with(ClassificationFailed("x"))

    sorting.sort(ticket.id)

    assert sorting.waiting() == []
    assert store.get(ticket.id).responsible is None


def test_a_bug_with_one_ticket_does_not_stop_the_others(store, sorting, model, caplog):
    first = store.add("ben@example.com", "One", NOW)
    second = store.add("ben@example.com", "Two", NOW)

    def fail_on_the_first():
        if model.calls == ["One"]:
            raise RuntimeError("could hold the text")

    model.during_call = fail_on_the_first
    sorting.sort_all([first.id, second.id])

    assert store.get(first.id).classification is None
    assert store.get(second.id).classification == RESULT
    assert sorting.waiting() == [first.id]
    assert "could hold the text" not in caplog.text


def test_a_late_answer_fills_the_rest_but_keeps_the_role_of_the_admin(store, sorting, model):
    ticket = store.add("ben@example.com", "Water!", NOW)

    def admin_is_faster():
        store.change(ticket.id, ADMIN, NOW, responsible=Responsible.SECRETARY)

    model.during_call = admin_is_faster
    sorting.sort(ticket.id)

    saved = store.get(ticket.id)
    assert (saved.responsible, saved.classification) == (Responsible.SECRETARY, RESULT)
    [change] = store.history(ticket.id)
    assert (change.old, change.new) == ("not_sorted", "secretary")


def test_a_start_sorts_what_was_waiting_without_blocking_the_app(store, sorting, model):
    from threading import Event

    free, done = Event(), Event()

    def wait():
        free.wait(5)
        done.set()

    model.during_call = wait
    ticket = store.add("ben@example.com", "Water!", NOW)
    app = create_app(Tickets(store, 20), sorting, None, None, google_client_id="x")

    with TestClient(app) as client:
        assert client.get("/config").status_code == 200  # answers while the model works
        assert store.get(ticket.id).classification is None
        free.set()
        assert done.wait(5)
        for _ in range(100):
            if store.get(ticket.id).classification:
                break
            Event().wait(0.02)

    assert store.get(ticket.id).classification == RESULT


def test_the_limit_of_tickets_counts_one_person_and_one_day(store):
    ben, cleo = User("ben@example.com", Role.RESIDENT), User("cleo@example.com", Role.RESIDENT)
    clock = [NOW.replace(day=26, hour=23, minute=59)]
    tickets = Tickets(store, daily_limit_per_user=1, now=lambda: clock[0])
    tickets.submit("Yesterday", ben)

    clock[0] = NOW.replace(hour=0, minute=0)
    tickets.submit("Today", ben)
    tickets.submit("Somebody else", cleo)

    with pytest.raises(TooManyTickets):
        tickets.submit("One more", ben)
