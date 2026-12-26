from typing import NamedTuple

from google.auth import exceptions, transport
from google.auth.transport.requests import Request
from google.oauth2 import id_token

# Our clock and Google's can differ a little.
CLOCK_SKEW_SECONDS = 10


class GoogleIdentity(NamedTuple):
    # Google's permanent id for the person. An email address can move to someone else, this cannot.
    google_id: str
    email: str


class GoogleUnavailable(Exception):
    """Google's public keys could not be loaded, so nobody can be checked right now."""


class GoogleVerifier:
    """Checks the token that Google's button gives to the page.

    Google signs it for our client ID, so a token made for another app is refused.
    """

    def __init__(self, client_id: str, request: transport.Request | None = None) -> None:
        self._client_id = client_id
        self._request = request or Request()

    def verify(self, credential: str) -> GoogleIdentity | None:
        """Returns who it is, or None when the token is not valid."""
        try:
            claims = id_token.verify_oauth2_token(
                credential,
                self._request,
                audience=self._client_id,
                clock_skew_in_seconds=CLOCK_SKEW_SECONDS,
            )
        except exceptions.TransportError as error:
            raise GoogleUnavailable from error
        except (ValueError, exceptions.GoogleAuthError):
            return None
        if claims.get("email_verified") is not True:
            return None
        return GoogleIdentity(google_id=claims["sub"], email=claims["email"].lower())
