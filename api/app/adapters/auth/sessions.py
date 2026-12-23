import hashlib
from datetime import UTC, datetime, timedelta

import jwt

from app.adapters.auth.accounts import Accounts
from app.domain.user import User

ALGORITHM = "HS256"
SESSION_LENGTH = timedelta(hours=8)


def fingerprint(stored_hash: str) -> str:
    """Ties a token to one password. A new password makes the old tokens invalid."""
    return hashlib.sha256(stored_hash.encode()).hexdigest()[:16]


class Sessions:
    """Makes and checks the signed token (JWT) that proves who is logged in.

    Anyone can read a JWT, but only the holder of the secret can sign one.
    """

    def __init__(self, accounts: Accounts, secret: str) -> None:
        self._accounts = accounts
        self._secret = secret

    def log_in(self, name: str, password: str) -> tuple[User, str] | None:
        """Returns the user and a token, or None when the name or the password is wrong."""
        if not self._accounts.password_matches(name, password):
            return None
        account = self._accounts.find(name)
        if account is None:  # removed a moment ago
            return None
        user, stored_hash = account
        claims = {
            "sub": name,
            "pwd": fingerprint(stored_hash),
            "exp": datetime.now(UTC) + SESSION_LENGTH,
        }
        return user, jwt.encode(claims, self._secret, algorithm=ALGORITHM)

    def user_of(self, token: str) -> User | None:
        """Returns the user, or None when the token is not valid (any more).

        The role comes from the database, not from the token, so a change works at once.
        """
        try:
            claims = jwt.decode(
                token,
                self._secret,
                algorithms=[ALGORITHM],
                options={"require": ["exp", "sub", "pwd"]},
            )
        except jwt.InvalidTokenError:
            return None
        account = self._accounts.find(claims["sub"])
        if account is None:
            return None
        user, stored_hash = account
        return user if claims["pwd"] == fingerprint(stored_hash) else None
