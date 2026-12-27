import sqlite3
from datetime import datetime

from app.adapters.database import connect
from app.domain.access import TicketFilter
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
from app.domain.user import Role

TICKETS = """
CREATE TABLE IF NOT EXISTS tickets (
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
)
"""

MESSAGES = """
CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL REFERENCES tickets (id),
    author TEXT NOT NULL,
    author_role TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL,
    as_admin INTEGER NOT NULL DEFAULT 0
)
"""

# Who changed the status or the responsible role, and when.
HISTORY = """
CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL REFERENCES tickets (id),
    author TEXT NOT NULL,
    author_role TEXT NOT NULL,
    as_admin INTEGER NOT NULL,
    kind TEXT NOT NULL,
    old_value TEXT NOT NULL,
    new_value TEXT NOT NULL,
    created_at TEXT NOT NULL
)
"""

SELECT = (
    "SELECT id, created_by, text, status, created_at, updated_at, "
    "priority, summary, responsible, sentiment, card_type, reply FROM tickets "
)


def upgrade(db: sqlite3.Connection) -> None:
    """Brings a database from an older version up to date. Does nothing the second time."""
    columns = [row[1] for row in db.execute("PRAGMA table_info(messages)")]
    if "as_admin" not in columns:
        # 0 is right for old messages: before this, an admin had no extra access to tickets.
        db.execute("ALTER TABLE messages ADD COLUMN as_admin INTEGER NOT NULL DEFAULT 0")


def to_ticket(row: tuple) -> Ticket:
    ticket_id, created_by, text, status, created_at, updated_at, *model = row
    priority, summary, responsible, sentiment, card_type, reply = model
    return Ticket(
        id=ticket_id,
        created_by=created_by,
        text=text,
        status=TicketStatus(status),
        created_at=datetime.fromisoformat(created_at),
        updated_at=datetime.fromisoformat(updated_at),
        classification=TicketClassification(
            priority=Priority(priority),
            summary=summary,
            responsible=Responsible(responsible),
            sentiment=Sentiment(sentiment),
            card_type=CardType(card_type),
            reply=reply,
        ),
    )


def add_change(db: sqlite3.Connection, ticket_id: int, change: Change) -> None:
    """Takes the open connection, so the change and its entry are saved together or not at all."""
    author = change.author
    db.execute(
        "INSERT INTO history (ticket_id, author, author_role, as_admin, "
        "kind, old_value, new_value, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            ticket_id,
            author.email,
            author.role,
            author.as_admin,
            change.kind,
            change.old,
            change.new,
            change.created_at.isoformat(),
        ),
    )


class SqliteTicketStore:
    """Adapter: implements the TicketStore port, in the same SQLite file as the accounts.

    These tables hold personal data: email addresses and what people wrote.
    """

    def __init__(self, path: str) -> None:
        self._path = path
        with connect(path) as db:
            db.execute(TICKETS)
            db.execute(MESSAGES)
            db.execute(HISTORY)
            db.execute("CREATE INDEX IF NOT EXISTS messages_ticket ON messages (ticket_id)")
            db.execute("CREATE INDEX IF NOT EXISTS history_ticket ON history (ticket_id)")
            upgrade(db)

    def add(
        self, created_by: str, text: str, classification: TicketClassification, now: datetime
    ) -> Ticket:
        with connect(self._path) as db:
            ticket_id = db.execute(
                "INSERT INTO tickets (created_by, text, status, created_at, updated_at, "
                "priority, summary, responsible, sentiment, card_type, reply) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    created_by,
                    text,
                    TicketStatus.NEW,
                    now.isoformat(),
                    now.isoformat(),
                    classification.priority,
                    classification.summary,
                    classification.responsible,
                    classification.sentiment,
                    classification.card_type,
                    classification.reply,
                ),
            ).lastrowid
        return Ticket(ticket_id, created_by, text, classification, TicketStatus.NEW, now, now)

    def get(self, ticket_id: int) -> Ticket | None:
        with connect(self._path) as db:
            row = db.execute(SELECT + "WHERE id = ?", (ticket_id,)).fetchone()
        return to_ticket(row) if row else None

    def all(self, only: TicketFilter | None = None) -> list[Ticket]:
        where, values = "", ()
        if only:
            where = "WHERE created_by = ? OR responsible = ? "
            values = (only.created_by, only.role)
        with connect(self._path) as db:
            rows = db.execute(SELECT + where + "ORDER BY id DESC", values).fetchall()
        return [to_ticket(row) for row in rows]

    def set_status(
        self, ticket_id: int, status: TicketStatus, author: Author, now: datetime
    ) -> None:
        with connect(self._path) as db:
            # Locks the file before reading, so the old value in the history is always right.
            db.execute("BEGIN IMMEDIATE")
            (old,) = db.execute("SELECT status FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
            if old == status:
                return
            db.execute(
                "UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?",
                (status, now.isoformat(), ticket_id),
            )
            add_change(db, ticket_id, Change(author, ChangeKind.STATUS, old, status, now))

    def set_responsible(
        self, ticket_id: int, responsible: Responsible, author: Author, now: datetime
    ) -> None:
        with connect(self._path) as db:
            db.execute("BEGIN IMMEDIATE")  # see set_status
            (old,) = db.execute(
                "SELECT responsible FROM tickets WHERE id = ?", (ticket_id,)
            ).fetchone()
            if old == responsible:
                return
            db.execute("UPDATE tickets SET responsible = ? WHERE id = ?", (responsible, ticket_id))
            add_change(db, ticket_id, Change(author, ChangeKind.RESPONSIBLE, old, responsible, now))

    def history(self, ticket_id: int) -> list[Change]:
        with connect(self._path) as db:
            rows = db.execute(
                "SELECT author, author_role, as_admin, kind, old_value, new_value, created_at "
                "FROM history WHERE ticket_id = ? ORDER BY id",
                (ticket_id,),
            ).fetchall()
        return [
            Change(
                author=Author(email, Role(role), bool(as_admin)),
                kind=ChangeKind(kind),
                old=old,
                new=new,
                created_at=datetime.fromisoformat(created_at),
            )
            for email, role, as_admin, kind, old, new, created_at in rows
        ]

    def add_message(self, ticket_id: int, message: Message) -> None:
        author = message.author
        created_at = message.created_at.isoformat()
        with connect(self._path) as db:
            db.execute(
                "INSERT INTO messages (ticket_id, author, author_role, as_admin, text, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (ticket_id, author.email, author.role, author.as_admin, message.text, created_at),
            )
            db.execute("UPDATE tickets SET updated_at = ? WHERE id = ?", (created_at, ticket_id))

    def messages(self, ticket_id: int) -> list[Message]:
        with connect(self._path) as db:
            rows = db.execute(
                "SELECT author, author_role, as_admin, text, created_at FROM messages "
                "WHERE ticket_id = ? ORDER BY id",
                (ticket_id,),
            ).fetchall()
        return [
            Message(
                Author(email, Role(role), bool(as_admin)), text, datetime.fromisoformat(created_at)
            )
            for email, role, as_admin, text, created_at in rows
        ]
