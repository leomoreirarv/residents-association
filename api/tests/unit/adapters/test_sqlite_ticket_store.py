import sqlite3
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from itertools import product

import pytest

from app.adapters.database import connect
from app.adapters.tickets import sqlite_store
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
    Ticket,
    TicketClassification,
    TicketStatus,
)
from app.domain.user import Role, User

NOW = datetime(2026, 12, 26, 10, 0, tzinfo=UTC)
LATER = NOW + timedelta(hours=1)
LEAK = TicketClassification(
    priority=Priority.HIGH,
    summary="Water leak.",
    sentiment=Sentiment.LOW,
    card_type=CardType.URGENT,
)
ANA = Author("ana@example.com", Role.SECRETARY)
BEN = Author("ben@example.com", Role.RESIDENT)
ADMIN = Author("ida@example.com", Role.RESIDENT, as_admin=True)

# The tables of the first version that saved tickets.
FIRST_VERSION = """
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
), (
    4, 'cleo@example.com', 'Water!', 'new',
    '2026-12-26T10:00:00+00:00', '2026-12-26T10:00:00+00:00',
    'high', 'Water leak.', 'treasurer', 'low', 'urgent', 'Thank you.'
), (
    9, 'dan@example.com', 'Deleted by hand', 'new',
    '2026-12-26T10:00:00+00:00', '2026-12-26T10:00:00+00:00',
    'high', 'Water leak.', 'treasurer', 'low', 'urgent', 'Thank you.'
);
DELETE FROM tickets WHERE id = 9;
INSERT INTO messages VALUES (
    7, 1, 'ana@example.com', 'secretary', 'Which floor?', '2026-12-26T11:00:00+00:00'
);
"""

# What the version with the history added to it.
SECOND_VERSION = (
    FIRST_VERSION
    + """
ALTER TABLE messages ADD COLUMN as_admin INTEGER NOT NULL DEFAULT 0;
CREATE TABLE history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL REFERENCES tickets (id),
    author TEXT NOT NULL,
    author_role TEXT NOT NULL,
    as_admin INTEGER NOT NULL,
    kind TEXT NOT NULL,
    old_value TEXT NOT NULL,
    new_value TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX history_ticket ON history (ticket_id);
INSERT INTO history VALUES (
    3, 1, 'ana@example.com', 'secretary', 0, 'status', 'new', 'acting', '2026-12-26T11:00:00+00:00'
);
"""
)
ACTING = Change(ANA, ChangeKind.STATUS, "new", "acting", LATER)


def add_sorted(
    store: SqliteTicketStore,
    sender: str,
    text: str,
    responsible: Responsible = Responsible.CHAIR_PERSON,
) -> Ticket:
    ticket_id = store.add(sender, text, NOW).id
    store.save_sorting(ticket_id, LEAK, responsible)
    return store.get(ticket_id)


@pytest.fixture
def path(tmp_path):
    return str(tmp_path / "app.db")


def test_a_ticket_survives_a_restart(path):
    saved = add_sorted(SqliteTicketStore(path), "ben@example.com", "Water!")

    assert saved.status is TicketStatus.NEW
    assert SqliteTicketStore(path).get(saved.id) == saved


def test_an_unknown_ticket_is_none(path):
    assert SqliteTicketStore(path).get(1) is None


def test_lists_newest_first_and_with_a_filter(path):
    store = SqliteTicketStore(path)
    first = add_sorted(store, "ben@example.com", "One")
    second = add_sorted(store, "cleo@example.com", "Two")

    assert store.all() == [second, first]
    assert store.all(TicketFilter("ben@example.com", Role.RESIDENT)) == [first]
    assert store.all(TicketFilter("ben@example.com", Role.CHAIR_PERSON)) == [second, first]
    assert store.all(TicketFilter("dan@example.com", Role.TREASURER)) == []


@pytest.mark.parametrize(("role", "is_admin"), list(product(Role, (True, False))))
def test_the_list_follows_the_same_rule_as_one_ticket(path, role, is_admin):
    store = SqliteTicketStore(path)
    for sender, responsible in product(("me@example.com", "ben@example.com"), Responsible):
        add_sorted(store, sender, "Water!", responsible)
        store.add(sender, "Not sorted", NOW)
    user = User("me@example.com", role, is_admin)

    listed = store.all(visible_tickets(user))

    assert listed == [ticket for ticket in store.all() if can(user, Action.SEE, ticket)]


def test_a_new_status_changes_only_that_ticket(path):
    store = SqliteTicketStore(path)
    first = add_sorted(store, "ben@example.com", "One")
    second = add_sorted(store, "ben@example.com", "Two")

    store.change(first.id, ANA, LATER, status=TicketStatus.ACTING)

    changed = store.get(first.id)
    assert (changed.status, changed.updated_at) == (TicketStatus.ACTING, LATER)
    assert store.get(second.id) == second


def test_messages_are_oldest_first_and_belong_to_one_ticket(path):
    store = SqliteTicketStore(path)
    first = add_sorted(store, "ben@example.com", "One")
    second = add_sorted(store, "ben@example.com", "Two")
    question = Message(ADMIN, "Which floor?", LATER)
    answer = Message(BEN, "The second.", LATER)

    store.add_message(first.id, question)
    store.add_message(first.id, answer)

    assert store.messages(first.id) == [question, answer]
    assert store.messages(second.id) == []
    assert store.get(first.id).updated_at == LATER


def test_the_history_remembers_who_changed_what(path):
    store = SqliteTicketStore(path)
    ticket = add_sorted(store, "ben@example.com", "One")
    other = add_sorted(store, "ben@example.com", "Two")

    store.change(ticket.id, ANA, LATER, status=TicketStatus.ACTING)
    store.change(ticket.id, ADMIN, LATER, responsible=Responsible.TREASURER)

    assert SqliteTicketStore(path).history(ticket.id) == [
        Change(ANA, ChangeKind.STATUS, "new", "acting", LATER),
        Change(ADMIN, ChangeKind.RESPONSIBLE, "chair_person", "treasurer", LATER),
    ]
    assert store.get(ticket.id).responsible is Responsible.TREASURER
    assert store.history(other.id) == []


def test_both_changes_are_saved_together_or_not_at_all(path):
    store = SqliteTicketStore(path)
    ticket = add_sorted(store, "ben@example.com", "One")
    both = {"status": TicketStatus.ACTING, "responsible": Responsible.TREASURER}
    with connect(path) as db:
        # The status is saved first. This makes the second change fail.
        db.execute(
            "CREATE TRIGGER broken BEFORE UPDATE OF responsible ON tickets "
            "BEGIN SELECT RAISE(ABORT, 'broken'); END"
        )

    with pytest.raises(sqlite3.IntegrityError):
        store.change(ticket.id, ANA, LATER, **both)
    assert (store.get(ticket.id), store.history(ticket.id)) == (ticket, [])

    with connect(path) as db:
        db.execute("DROP TRIGGER broken")
    store.change(ticket.id, ANA, LATER, **both)
    changed = store.get(ticket.id)
    assert (changed.status, changed.responsible) == (TicketStatus.ACTING, Responsible.TREASURER)
    assert [change.new for change in store.history(ticket.id)] == ["acting", "treasurer"]


def test_changes_at_the_same_time_keep_the_right_old_value(path):
    store = SqliteTicketStore(path)
    ticket = add_sorted(store, "ben@example.com", "One")
    statuses = [TicketStatus.ACTING, TicketStatus.POSTPONED, TicketStatus.CLOSED] * 20
    roles = list(Responsible) * 20

    with ThreadPoolExecutor(max_workers=8) as pool:
        jobs = [pool.submit(store.change, ticket.id, ANA, LATER, status=s) for s in statuses]
        jobs += [pool.submit(store.change, ticket.id, ANA, LATER, responsible=r) for r in roles]
    for job in jobs:
        job.result()  # raises the error of the thread, if there was one

    for kind, first in ((ChangeKind.STATUS, "new"), (ChangeKind.RESPONSIBLE, "chair_person")):
        changes = [change for change in store.history(ticket.id) if change.kind is kind]
        assert changes
        assert [c.old for c in changes] == [first] + [c.new for c in changes[:-1]]


def test_a_forward_does_not_change_the_time_that_the_sender_sees(path):
    store = SqliteTicketStore(path)
    ticket = add_sorted(store, "ben@example.com", "One")

    store.change(ticket.id, ANA, LATER, responsible=Responsible.TREASURER)

    assert store.get(ticket.id).updated_at == NOW


def test_the_same_value_again_changes_nothing(path):
    store = SqliteTicketStore(path)
    ticket = add_sorted(store, "ben@example.com", "One")

    store.change(ticket.id, ANA, LATER, status=TicketStatus.NEW)
    store.change(ticket.id, ANA, LATER, responsible=Responsible.CHAIR_PERSON)

    assert store.history(ticket.id) == []
    assert store.get(ticket.id) == ticket


def test_without_a_history_entry_the_change_is_not_saved_either(path):
    store = SqliteTicketStore(path)
    ticket = add_sorted(store, "ben@example.com", "One")
    with connect(path) as db:
        db.execute("DROP TABLE history")

    with pytest.raises(sqlite3.OperationalError):
        store.change(ticket.id, ANA, LATER, status=TicketStatus.ACTING)
    with pytest.raises(sqlite3.OperationalError):
        store.change(ticket.id, ANA, LATER, responsible=Responsible.TREASURER)

    assert store.get(ticket.id) == ticket


def test_an_answer_for_a_ticket_that_does_not_wait_changes_nothing(path):
    store = SqliteTicketStore(path)
    done = add_sorted(store, "ben@example.com", "One")
    given_up = store.add("ben@example.com", "Two", NOW)
    store.stop_sorting(given_up.id)
    other = replace(LEAK, summary="Something else.")

    store.save_sorting(done.id, other, Responsible.SECRETARY)
    store.save_sorting(given_up.id, other, Responsible.SECRETARY)

    assert store.get(done.id) == done
    assert store.get(given_up.id) == given_up


OLD_VERSIONS = pytest.mark.parametrize(
    ("script", "history"),
    [(FIRST_VERSION, []), (SECOND_VERSION, [ACTING])],
    ids=["without history", "with history"],
)


@OLD_VERSIONS
def test_upgrades_a_database_from_an_older_version(path, script, history):
    with connect(path) as db:
        db.executescript(script)

    SqliteTicketStore(path)
    store = SqliteTicketStore(path)  # the second start must work too

    newer, older = store.all()
    assert (newer.id, newer.responsible) == (4, Responsible.TREASURER)
    assert older == Ticket(
        1,
        "ben@example.com",
        "Water!",
        Responsible.CHAIR_PERSON,
        LEAK,
        TicketStatus.ACTING,
        NOW,
        LATER,
    )
    assert store.messages(1) == [Message(ANA, "Which floor?", LATER)]
    assert store.history(1) == history
    assert store.waiting(max_attempts=3) == []  # they are sorted already
    with connect(path) as db:
        assert db.execute("SELECT id, reply FROM tickets").fetchall() == [
            (1, "Thank you."),
            (4, "Thank you."),
        ]


@OLD_VERSIONS
def test_everything_works_after_an_upgrade(path, script, history):
    with connect(path) as db:
        db.executescript(script)
    store = SqliteTicketStore(path)

    new = store.add("ben@example.com", "New", NOW)
    store.add_message(new.id, Message(ADMIN, "Any news?", LATER))
    store.change(1, ANA, LATER, status=TicketStatus.CLOSED)
    store.change(1, ANA, LATER, responsible=Responsible.TREASURER)

    # Not 5 and not 9: that number belonged to the ticket that somebody deleted.
    assert (new.id, new.responsible, new.classification) == (10, None, None)
    assert store.waiting(max_attempts=3) == [10]
    assert store.messages(10)[0].author == ADMIN
    assert [change.new for change in store.history(1)[len(history) :]] == ["closed", "treasurer"]
    # The other tables still point to a table that exists.
    with connect(path) as db:
        db.execute("PRAGMA foreign_keys = ON")
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []
        for table in ("messages", "history"):
            assert db.execute(f"PRAGMA foreign_key_list({table})").fetchone()[2] == "tickets"


def test_an_upgrade_that_fails_changes_nothing(path, monkeypatch):
    with connect(path) as db:
        db.executescript(FIRST_VERSION)
        before = "\n".join(db.iterdump())

    def broken(db):
        real(db)
        raise sqlite3.OperationalError("disk full")

    real = sqlite_store.allow_unsorted_tickets
    monkeypatch.setattr(sqlite_store, "allow_unsorted_tickets", broken)
    with pytest.raises(sqlite3.OperationalError):
        SqliteTicketStore(path)

    with connect(path) as db:
        assert "\n".join(db.iterdump()) == before
