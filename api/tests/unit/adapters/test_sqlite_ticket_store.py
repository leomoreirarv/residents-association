from datetime import UTC, datetime, timedelta

import pytest

from app.adapters.tickets.sqlite_store import SqliteTicketStore
from app.domain.ticket import (
    CardType,
    Message,
    Priority,
    Responsible,
    Sentiment,
    TicketClassification,
    TicketStatus,
)
from app.domain.user import Role

NOW = datetime(2026, 12, 26, 10, 0, tzinfo=UTC)
LATER = NOW + timedelta(hours=1)
LEAK = TicketClassification(
    priority=Priority.HIGH,
    summary="Water leak.",
    responsible=Responsible.CHAIR_PERSON,
    sentiment=Sentiment.LOW,
    card_type=CardType.URGENT,
    reply="Thank you.",
)


@pytest.fixture
def path(tmp_path):
    return str(tmp_path / "app.db")


def test_a_ticket_survives_a_restart(path):
    saved = SqliteTicketStore(path).add("ben@example.com", "Water!", LEAK, NOW)

    assert saved.status is TicketStatus.NEW
    assert SqliteTicketStore(path).get(saved.id) == saved


def test_an_unknown_ticket_is_none(path):
    assert SqliteTicketStore(path).get(1) is None


def test_lists_newest_first_and_by_person(path):
    store = SqliteTicketStore(path)
    first = store.add("ben@example.com", "One", LEAK, NOW)
    second = store.add("cleo@example.com", "Two", LEAK, NOW)

    assert store.all() == [second, first]
    assert store.all(created_by="ben@example.com") == [first]


def test_a_new_status_changes_only_that_ticket(path):
    store = SqliteTicketStore(path)
    first = store.add("ben@example.com", "One", LEAK, NOW)
    second = store.add("ben@example.com", "Two", LEAK, NOW)

    store.set_status(first.id, TicketStatus.ACTING, LATER)

    changed = store.get(first.id)
    assert (changed.status, changed.updated_at) == (TicketStatus.ACTING, LATER)
    assert store.get(second.id) == second


def test_messages_are_oldest_first_and_belong_to_one_ticket(path):
    store = SqliteTicketStore(path)
    first = store.add("ben@example.com", "One", LEAK, NOW)
    second = store.add("ben@example.com", "Two", LEAK, NOW)
    question = Message("ana@example.com", Role.SECRETARY, "Which floor?", LATER)
    answer = Message("ben@example.com", Role.RESIDENT, "The second.", LATER)

    store.add_message(first.id, question)
    store.add_message(first.id, answer)

    assert store.messages(first.id) == [question, answer]
    assert store.messages(second.id) == []
    assert store.get(first.id).updated_at == LATER
