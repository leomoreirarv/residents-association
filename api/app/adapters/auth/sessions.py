from datetime import UTC, datetime, timedelta

import jwt

from app.adapters.auth.accounts import Accounts
from app.adapters.auth.google import GoogleVerifier
from app.domain.user import User

ALGORITHM = "HS256"
SESSION_LENGTH = timedelta(hours=8)


class NotApproved(Exception):
    """A real Google account, but its address is not on our list."""


class Sessions:
    """Makes and checks our own signed token (JWT) that proves who is logged in.

    Google's token is only used once, at login. Ours lasts longer and needs no call to Google.
    Anyone can read a JWT, but only the holder of the secret can sign one.
    """

    def __init__(self, accounts: Accounts, google: GoogleVerifier, secret: str) -> None:
        self._accounts = accounts
        self._google = google
        self._secret = secret

    def log_in(self, credential: str) -> tuple[User, str] | None:
        """Returns the user and our token, or None when Google's token is not valid.

        Raises NotApproved or GoogleUnavailable.
        """
        identity = self._google.verify(credential)
        if identity is None:
            return None
        user = self._accounts.log_in(identity)
        if user is None:
            raise NotApproved
        claims = {"sub": identity.google_id, "exp": datetime.now(UTC) + SESSION_LENGTH}
        return user, jwt.encode(claims, self._secret, algorithm=ALGORITHM)

    def user_of(self, token: str) -> User | None:
        """Returns the user, or None when the token is not valid (any more).

        The user comes from the database, so a new role or a removal works at once.
        """
        try:
            claims = jwt.decode(
                token,
                self._secret,
                algorithms=[ALGORITHM],
                options={"require": ["exp", "sub"]},
            )
        except jwt.InvalidTokenError:
            return None
        return self._accounts.by_google_id(claims["sub"])
