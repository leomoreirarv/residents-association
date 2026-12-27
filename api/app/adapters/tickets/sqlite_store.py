import sqlite3
from datetime import datetime

from app.adapters.database import connect
from app.domain.access import TicketFilter
from app.domain.ticket import (
    NOT_SORTED,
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

# "responsible" is empty until the model or an admin picks a role. The other columns of the
# model are empty until it has sorted the ticket. "reply" is from an older version, which
# let the model answer. Nothing uses it any more.
# sort_state: waiting (also while the model works), done, or failed.
TICKET_COLUMNS = """
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_by TEXT NOT NULL,
    text TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    priority TEXT,
    summary TEXT,
    responsible TEXT,
    sentiment TEXT,
    card_type TEXT,
    reply TEXT,
    sort_state TEXT NOT NULL,
    sort_attempts INTEGER NOT NULL DEFAULT 0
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
    "responsible, priority, summary, sentiment, card_type FROM tickets "
)


def upgrade(db: sqlite3.Connection) -> None:
    """Brings a database from an older version up to date. Does nothing the second time."""
    if "as_admin" not in columns_of(db, "messages"):
        # 0 is right for old messages: before this, an admin had no extra access to tickets.
        db.execute("ALTER TABLE messages ADD COLUMN as_admin INTEGER NOT NULL DEFAULT 0")

    if "sort_state" not in columns_of(db, "tickets"):
        allow_unsorted_tickets(db)


def columns_of(db: sqlite3.Connection, table: str) -> list[str]:
    return [row[1] for row in db.execute(f"PRAGMA table_info({table})")]


def allow_unsorted_tickets(db: sqlite3.Connection) -> None:
    """In older versions, the columns of the model could not be empty.

    SQLite cannot change that on a table, so we copy the rows to a new one with the same name.
    """
    (last_id,) = db.execute(
        "SELECT COALESCE(MAX(seq), 0) FROM sqlite_sequence WHERE name = 'tickets'"
    ).fetchone()
    db.execute(f"CREATE TABLE new_tickets ({TICKET_COLUMNS})")
    columns = (
        "id, created_by, text, status, created_at, updated_at, "
        "priority, summary, responsible, sentiment, card_type, reply"
    )
    db.execute(
        f"INSERT INTO new_tickets ({columns}, sort_state) SELECT {columns}, 'done' FROM tickets"
    )
    # This order matters. Renaming the old table would also change the REFERENCES in the
    # other tables, and they would point to a table that is gone.
    db.execute("DROP TABLE tickets")
    db.execute("ALTER TABLE new_tickets RENAME TO tickets")
    # SQLite remembers the last number it gave out. Without this, the number of a ticket that
    # somebody deleted by hand could be used again, and get the replies of the old ticket.
    db.execute("DELETE FROM sqlite_sequence WHERE name = 'tickets'")
    db.execute("INSERT INTO sqlite_sequence (name, seq) VALUES ('tickets', ?)", (last_id,))


def to_ticket(row: tuple) -> Ticket:
    ticket_id, created_by, text, status, created_at, updated_at, responsible, *model = row
    return Ticket(
        id=ticket_id,
        created_by=created_by,
        text=text,
        status=TicketStatus(status),
        created_at=datetime.fromisoformat(created_at),
        updated_at=datetime.fromisoformat(updated_at),
        responsible=Responsible(responsible) if responsible else None,
        classification=to_classification(*model),
    )


def to_classification(
    priority: str | None, summary: str | None, sentiment: str | None, card_type: str | None
) -> TicketClassification | None:
    # The four are saved together, so one of them tells enough.
    if priority is None:
        return None
    return TicketClassification(
        priority=Priority(priority),
        summary=summary,
        sentiment=Sentiment(sentiment),
        card_type=CardType(card_type),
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
            # One transaction: when an upgrade fails, the file stays as it was.
            db.execute("BEGIN IMMEDIATE")
            db.execute(f"CREATE TABLE IF NOT EXISTS tickets ({TICKET_COLUMNS})")
            db.execute(MESSAGES)
            db.execute(HISTORY)
            db.execute("CREATE INDEX IF NOT EXISTS messages_ticket ON messages (ticket_id)")
            db.execute("CREATE INDEX IF NOT EXISTS history_ticket ON history (ticket_id)")
            upgrade(db)

    def add(self, created_by: str, text: str, now: datetime) -> Ticket:
        with connect(self._path) as db:
            ticket_id = db.execute(
                "INSERT INTO tickets "
                "(created_by, text, status, created_at, updated_at, sort_state) "
                "VALUES (?, ?, ?, ?, ?, 'waiting')",
                (created_by, text, TicketStatus.NEW, now.isoformat(), now.isoformat()),
            ).lastrowid
        return Ticket(ticket_id, created_by, text, None, None, TicketStatus.NEW, now, now)

    def count_since(self, created_by: str, start: datetime) -> int:
        with connect(self._path) as db:
            (count,) = db.execute(
                "SELECT COUNT(*) FROM tickets WHERE created_by = ? AND created_at >= ?",
                (created_by, start.isoformat()),
            ).fetchone()
        return count

    def waiting(self, max_attempts: int) -> list[int]:
        with connect(self._path) as db:
            rows = db.execute(
                "SELECT id FROM tickets WHERE sort_state = 'waiting' AND sort_attempts < ? "
                "ORDER BY id",
                (max_attempts,),
            ).fetchall()
        return [ticket_id for (ticket_id,) in rows]

    def start_sorting(self, ticket_id: int, max_attempts: int) -> Ticket | None:
        with connect(self._path) as db:
            started = db.execute(
                "UPDATE tickets SET sort_attempts = sort_attempts + 1 "
                "WHERE id = ? AND sort_state = 'waiting' AND sort_attempts < ?",
                (ticket_id, max_attempts),
            )
            if started.rowcount == 0:
                return None
        return self.get(ticket_id)

    def save_sorting(
        self, ticket_id: int, classification: TicketClassification, responsible: Responsible
    ) -> None:
        with connect(self._path) as db:
            db.execute(
                "UPDATE tickets SET priority = ?, summary = ?, sentiment = ?, card_type = ?, "
                # COALESCE keeps the first one that is not empty: the role an admin picked.
                "responsible = COALESCE(responsible, ?), sort_state = 'done' "
                "WHERE id = ? AND sort_state = 'waiting'",
                (
                    classification.priority,
                    classification.summary,
                    classification.sentiment,
                    classification.card_type,
                    responsible,
                    ticket_id,
                ),
            )

    def stop_sorting(self, ticket_id: int) -> None:
        with connect(self._path) as db:
            db.execute(
                "UPDATE tickets SET sort_state = 'failed' WHERE id = ? AND sort_state = 'waiting'",
                (ticket_id,),
            )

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
            old = old or NOT_SORTED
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
