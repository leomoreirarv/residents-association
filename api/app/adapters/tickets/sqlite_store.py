from datetime import datetime

from app.adapters.database import connect
from app.domain.ticket import (
    CardType,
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
    created_at TEXT NOT NULL
)
"""

SELECT = (
    "SELECT id, created_by, text, status, created_at, updated_at, "
    "priority, summary, responsible, sentiment, card_type, reply FROM tickets "
)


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


class SqliteTicketStore:
    """Adapter: implements the TicketStore port, in the same SQLite file as the accounts.

    These tables hold personal data: email addresses and what people wrote.
    """

    def __init__(self, path: str) -> None:
        self._path = path
        with connect(path) as db:
            db.execute(TICKETS)
            db.execute(MESSAGES)
            db.execute("CREATE INDEX IF NOT EXISTS messages_ticket ON messages (ticket_id)")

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

    def all(self, created_by: str | None = None) -> list[Ticket]:
        where, values = ("", ()) if created_by is None else ("WHERE created_by = ? ", (created_by,))
        with connect(self._path) as db:
            rows = db.execute(SELECT + where + "ORDER BY id DESC", values).fetchall()
        return [to_ticket(row) for row in rows]

    def set_status(self, ticket_id: int, status: TicketStatus, now: datetime) -> None:
        with connect(self._path) as db:
            db.execute(
                "UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?",
                (status, now.isoformat(), ticket_id),
            )

    def add_message(self, ticket_id: int, message: Message) -> None:
        created_at = message.created_at.isoformat()
        with connect(self._path) as db:
            db.execute(
                "INSERT INTO messages (ticket_id, author, author_role, text, created_at) "
                "VALUES (?, ?, ?, ?, ?)",
                (ticket_id, message.author, message.author_role, message.text, created_at),
            )
            db.execute("UPDATE tickets SET updated_at = ? WHERE id = ?", (created_at, ticket_id))

    def messages(self, ticket_id: int) -> list[Message]:
        with connect(self._path) as db:
            rows = db.execute(
                "SELECT author, author_role, text, created_at FROM messages "
                "WHERE ticket_id = ? ORDER BY id",
                (ticket_id,),
            ).fetchall()
        return [
            Message(author, Role(role), text, datetime.fromisoformat(created_at))
            for author, role, text, created_at in rows
        ]
