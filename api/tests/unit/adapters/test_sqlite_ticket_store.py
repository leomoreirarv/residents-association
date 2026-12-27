import sqlite3
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from itertools import product

import pytest

from app.adapters.database import connect
from app.adapters.tickets.sqlite_store import SqliteTicketStore
from app.domain.access import Action, TicketFilter, can, visible_tickets
from app.domain.ticket import (
    Author,
    CardType,
    Change,
    ChangeKind,
    Message,
    Priority,
    Responsible,
    Sentiment,
    TicketClassification,
    TicketStatus,
)
from app.domain.user import Role, User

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
ANA = Author("ana@example.com", Role.SECRETARY)
BEN = Author("ben@example.com", Role.RESIDENT)
ADMIN = Author("ida@example.com", Role.RESIDENT, as_admin=True)

# The tables as they were before the history and the "as_admin" column.
OLD_DATABASE = """
CREATE TABLE tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_by TEXT NOT NULL,
    text TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    priority TEXT NOT NULL,
    summary TEXT NOT NULL,
    responsible TEXT NOT NULL,
    sentiment TEXT NOT NULL,
    card_type TEXT NOT NULL,
    reply TEXT NOT NULL
);
CREATE TABLE messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL REFERENCES tickets (id),
    author TEXT NOT NULL,
    author_role TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX messages_ticket ON messages (ticket_id);
INSERT INTO tickets VALUES (
    1, 'ben@example.com', 'Water!', 'acting',
    '2026-12-26T10:00:00+00:00', '2026-12-26T11:00:00+00:00',
    'high', 'Water leak.', 'chair_person', 'low', 'urgent', 'Thank you.'
);
INSERT INTO messages VALUES (
    1, 1, 'ana@example.com', 'secretary', 'Which floor?', '2026-12-26T11:00:00+00:00'
);
"""


@pytest.fixture
def path(tmp_path):
    return str(tmp_path / "app.db")


def test_a_ticket_survives_a_restart(path):
    saved = SqliteTicketStore(path).add("ben@example.com", "Water!", LEAK, NOW)

    assert saved.status is TicketStatus.NEW
    assert SqliteTicketStore(path).get(saved.id) == saved


def test_an_unknown_ticket_is_none(path):
    assert SqliteTicketStore(path).get(1) is None


def test_lists_newest_first_and_with_a_filter(path):
    store = SqliteTicketStore(path)
    first = store.add("ben@example.com", "One", LEAK, NOW)
    second = store.add("cleo@example.com", "Two", LEAK, NOW)

    assert store.all() == [second, first]
    assert store.all(TicketFilter("ben@example.com", Role.RESIDENT)) == [first]
    assert store.all(TicketFilter("ben@example.com", Role.CHAIR_PERSON)) == [second, first]
    assert store.all(TicketFilter("dan@example.com", Role.TREASURER)) == []


@pytest.mark.parametrize(("role", "is_admin"), list(product(Role, (True, False))))
def test_the_list_follows_the_same_rule_as_one_ticket(path, role, is_admin):
    store = SqliteTicketStore(path)
    for sender, responsible in product(("me@example.com", "ben@example.com"), Responsible):
        store.add(sender, "Water!", replace(LEAK, responsible=responsible), NOW)
    user = User("me@example.com", role, is_admin)

    listed = store.all(visible_tickets(user))

    assert listed == [ticket for ticket in store.all() if can(user, Action.SEE, ticket)]


def test_a_new_status_changes_only_that_ticket(path):
    store = SqliteTicketStore(path)
    first = store.add("ben@example.com", "One", LEAK, NOW)
    second = store.add("ben@example.com", "Two", LEAK, NOW)

    store.set_status(first.id, TicketStatus.ACTING, ANA, LATER)

    changed = store.get(first.id)
    assert (changed.status, changed.updated_at) == (TicketStatus.ACTING, LATER)
    assert store.get(second.id) == second


def test_messages_are_oldest_first_and_belong_to_one_ticket(path):
    store = SqliteTicketStore(path)
    first = store.add("ben@example.com", "One", LEAK, NOW)
    second = store.add("ben@example.com", "Two", LEAK, NOW)
    question = Message(ADMIN, "Which floor?", LATER)
    answer = Message(BEN, "The second.", LATER)

    store.add_message(first.id, question)
    store.add_message(first.id, answer)

    assert store.messages(first.id) == [question, answer]
    assert store.messages(second.id) == []
    assert store.get(first.id).updated_at == LATER


def test_the_history_remembers_who_changed_what(path):
    store = SqliteTicketStore(path)
    ticket = store.add("ben@example.com", "One", LEAK, NOW)
    other = store.add("ben@example.com", "Two", LEAK, NOW)

    store.set_status(ticket.id, TicketStatus.ACTING, ANA, LATER)
    store.set_responsible(ticket.id, Responsible.TREASURER, ADMIN, LATER)

    assert SqliteTicketStore(path).history(ticket.id) == [
        Change(ANA, ChangeKind.STATUS, "new", "acting", LATER),
        Change(ADMIN, ChangeKind.RESPONSIBLE, "chair_person", "treasurer", LATER),
    ]
    assert store.get(ticket.id).classification.responsible is Responsible.TREASURER
    assert store.history(other.id) == []


def test_changes_at_the_same_time_keep_the_right_old_value(path):
    store = SqliteTicketStore(path)
    ticket = store.add("ben@example.com", "One", LEAK, NOW)
    statuses = [TicketStatus.ACTING, TicketStatus.POSTPONED, TicketStatus.CLOSED] * 20
    roles = list(Responsible) * 20

    with ThreadPoolExecutor(max_workers=8) as pool:
        jobs = [pool.submit(store.set_status, ticket.id, s, ANA, LATER) for s in statuses]
        jobs += [pool.submit(store.set_responsible, ticket.id, r, ANA, LATER) for r in roles]
    for job in jobs:
        job.result()  # raises the error of the thread, if there was one

    for kind, first in ((ChangeKind.STATUS, "new"), (ChangeKind.RESPONSIBLE, "chair_person")):
        changes = [change for change in store.history(ticket.id) if change.kind is kind]
        assert changes
        assert [c.old for c in changes] == [first] + [c.new for c in changes[:-1]]


def test_a_forward_does_not_change_the_time_that_the_sender_sees(path):
    store = SqliteTicketStore(path)
    ticket = store.add("ben@example.com", "One", LEAK, NOW)

    store.set_responsible(ticket.id, Responsible.TREASURER, ANA, LATER)

    assert store.get(ticket.id).updated_at == NOW


def test_the_same_value_again_changes_nothing(path):
    store = SqliteTicketStore(path)
    ticket = store.add("ben@example.com", "One", LEAK, NOW)

    store.set_status(ticket.id, TicketStatus.NEW, ANA, LATER)
    store.set_responsible(ticket.id, Responsible.CHAIR_PERSON, ANA, LATER)

    assert store.history(ticket.id) == []
    assert store.get(ticket.id) == ticket


def test_without_a_history_entry_the_change_is_not_saved_either(path):
    store = SqliteTicketStore(path)
    ticket = store.add("ben@example.com", "One", LEAK, NOW)
    with connect(path) as db:
        db.execute("DROP TABLE history")

    with pytest.raises(sqlite3.OperationalError):
        store.set_status(ticket.id, TicketStatus.ACTING, ANA, LATER)
    with pytest.raises(sqlite3.OperationalError):
        store.set_responsible(ticket.id, Responsible.TREASURER, ANA, LATER)

    assert store.get(ticket.id) == ticket


def test_upgrades_a_database_from_the_version_without_history(path):
    with connect(path) as db:
        db.executescript(OLD_DATABASE)

    SqliteTicketStore(path)
    store = SqliteTicketStore(path)  # the second start must work too

    [ticket] = store.all()
    assert (ticket.status, ticket.classification) == (TicketStatus.ACTING, LEAK)
    assert store.messages(1) == [Message(ANA, "Which floor?", LATER)]
    assert store.history(1) == []

    store.add_message(1, Message(ADMIN, "Any news?", LATER))
    store.set_status(1, TicketStatus.CLOSED, ANA, LATER)
    store.set_responsible(1, Responsible.TREASURER, ANA, LATER)

    assert store.messages(1)[1].author == ADMIN
    assert [change.new for change in store.history(1)] == ["closed", "treasurer"]
