import sqlite3

from app.adapters.auth.google import GoogleIdentity
from app.adapters.database import connect
from app.domain.user import Role, User

# google_id is empty until the first login.
SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
    email TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    google_id TEXT UNIQUE,
    is_admin INTEGER NOT NULL DEFAULT 0
)
"""


def upgrade(db: sqlite3.Connection) -> None:
    """Brings a database from an older version up to date. Does nothing the second time."""
    columns = [row[1] for row in db.execute("PRAGMA table_info(accounts)")]
    if "is_admin" not in columns:
        db.execute("ALTER TABLE accounts ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0")
    # The first version had one role for the whole committee. We cannot know the post of these
    # people, so they start as residents until an admin gives them one.
    db.execute("UPDATE accounts SET role = 'resident' WHERE role = 'committee'")


class Accounts:
    """The approved email addresses, in the same SQLite file as the usage."""

    def __init__(self, path: str) -> None:
        self._path = path
        with connect(path) as db:
            db.execute(SCHEMA)
            upgrade(db)

    def save(self, user: User) -> None:
        """For the command line: add and set_role in one. Ignores is_admin, see set_admin."""
        with connect(self._path) as db:
            db.execute(
                "INSERT INTO accounts (email, role) VALUES (?, ?) "
                "ON CONFLICT (email) DO UPDATE SET role = excluded.role",
                (user.email, user.role),
            )

    def add(self, email: str, role: Role) -> bool:
        with connect(self._path) as db:
            added = db.execute(
                "INSERT INTO accounts (email, role) VALUES (?, ?) ON CONFLICT (email) DO NOTHING",
                (email, role),
            )
            return added.rowcount > 0

    def set_role(self, email: str, role: Role) -> bool:
        with connect(self._path) as db:
            changed = db.execute("UPDATE accounts SET role = ? WHERE email = ?", (role, email))
            return changed.rowcount > 0

    def set_admin(self, email: str, is_admin: bool) -> bool:
        """Returns False when the address is not on the list."""
        with connect(self._path) as db:
            changed = db.execute(
                "UPDATE accounts SET is_admin = ? WHERE email = ?", (is_admin, email)
            )
            return changed.rowcount > 0

    def remove(self, email: str) -> bool:
        with connect(self._path) as db:
            return db.execute("DELETE FROM accounts WHERE email = ?", (email,)).rowcount > 0

    def all(self) -> list[User]:
        with connect(self._path) as db:
            rows = db.execute(
                "SELECT email, role, is_admin FROM accounts ORDER BY role, email"
            ).fetchall()
        return [User(email, Role(role), bool(admin)) for email, role, admin in rows]

    def by_google_id(self, google_id: str) -> User | None:
        with connect(self._path) as db:
            row = db.execute(
                "SELECT email, role, is_admin FROM accounts WHERE google_id = ?", (google_id,)
            ).fetchone()
        return User(row[0], Role(row[1]), bool(row[2])) if row else None

    def log_in(self, identity: GoogleIdentity) -> User | None:
        """Returns the user, or None when the address is not approved.

        The first login ties the address to that Google account. If the address later
        belongs to somebody else, they do not get in.
        """
        with connect(self._path) as db:
            known = db.execute(
                "SELECT 1 FROM accounts WHERE google_id = ?", (identity.google_id,)
            ).fetchone()
            if not known:
                db.execute(
                    "UPDATE accounts SET google_id = ? WHERE email = ? AND google_id IS NULL",
                    (identity.google_id, identity.email),
                )
        return self.by_google_id(identity.google_id)
