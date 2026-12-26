from app.adapters.auth.google import GoogleIdentity
from app.adapters.database import connect
from app.domain.user import Role, User

# google_id is empty until the first login.
SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
    email TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    google_id TEXT UNIQUE
)
"""


class Accounts:
    """The approved email addresses, in the same SQLite file as the usage."""

    def __init__(self, path: str) -> None:
        self._path = path
        with connect(path) as db:
            db.execute(SCHEMA)

    def save(self, user: User) -> None:
        """Approves the address, or changes its role."""
        with connect(self._path) as db:
            db.execute(
                "INSERT INTO accounts (email, role) VALUES (?, ?) "
                "ON CONFLICT (email) DO UPDATE SET role = excluded.role",
                (user.email, user.role),
            )

    def remove(self, email: str) -> bool:
        with connect(self._path) as db:
            return db.execute("DELETE FROM accounts WHERE email = ?", (email,)).rowcount > 0

    def all(self) -> list[User]:
        with connect(self._path) as db:
            rows = db.execute("SELECT email, role FROM accounts ORDER BY role, email").fetchall()
        return [User(email, Role(role)) for email, role in rows]

    def by_google_id(self, google_id: str) -> User | None:
        with connect(self._path) as db:
            row = db.execute(
                "SELECT email, role FROM accounts WHERE google_id = ?", (google_id,)
            ).fetchone()
        return User(row[0], Role(row[1])) if row else None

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
