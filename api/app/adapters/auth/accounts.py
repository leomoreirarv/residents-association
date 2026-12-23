from threading import Semaphore

from pwdlib import PasswordHash

from app.adapters.database import connect
from app.domain.user import Role, User

SCHEMA = """
CREATE TABLE IF NOT EXISTS accounts (
    name TEXT PRIMARY KEY,
    role TEXT NOT NULL,
    password_hash TEXT NOT NULL
)
"""

# Argon2 is slow and uses about 64 MB for each check, on purpose, so guessing is expensive.
# Two at a time keeps the small Fly machine from running out of memory.
MAX_PARALLEL_CHECKS = 2

password_hash = PasswordHash.recommended()


class Accounts:
    """Who can log in, in the same SQLite file as the usage. Only password hashes are saved."""

    def __init__(self, path: str) -> None:
        self._path = path
        self._checks = Semaphore(MAX_PARALLEL_CHECKS)
        # Checked when the name is unknown, so both cases take the same time
        # and an attacker cannot find out which names exist.
        self._dummy_hash = password_hash.hash("not a real password")
        with connect(path) as db:
            db.execute(SCHEMA)

    def save(self, user: User, password: str) -> None:
        """Adds the account, or replaces its role and password."""
        with connect(self._path) as db:
            db.execute(
                "INSERT OR REPLACE INTO accounts (name, role, password_hash) VALUES (?, ?, ?)",
                (user.name, user.role, password_hash.hash(password)),
            )

    def remove(self, name: str) -> bool:
        with connect(self._path) as db:
            return db.execute("DELETE FROM accounts WHERE name = ?", (name,)).rowcount > 0

    def all(self) -> list[User]:
        with connect(self._path) as db:
            rows = db.execute("SELECT name, role FROM accounts ORDER BY role, name").fetchall()
        return [User(name, Role(role)) for name, role in rows]

    def find(self, name: str) -> tuple[User, str] | None:
        """The user and the password hash."""
        with connect(self._path) as db:
            row = db.execute(
                "SELECT role, password_hash FROM accounts WHERE name = ?", (name,)
            ).fetchone()
        return (User(name, Role(row[0])), row[1]) if row else None

    def password_matches(self, name: str, password: str) -> bool:
        account = self.find(name)
        with self._checks:
            matches = password_hash.verify(password, account[1] if account else self._dummy_hash)
        return account is not None and matches
