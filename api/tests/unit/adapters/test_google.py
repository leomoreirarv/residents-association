import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from app.adapters.auth.google import GoogleIdentity, GoogleUnavailable, GoogleVerifier

CLIENT_ID = "ours.apps.googleusercontent.com"
GOOGLE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def google_keys(status=200):
    """Stands in for the page where Google publishes its public keys."""
    pem = GOOGLE_KEY.public_key().public_bytes(Encoding.PEM, PublicFormat.SubjectPublicKeyInfo)
    body = json.dumps({"k1": pem.decode()}).encode()
    return lambda _url, **_options: SimpleNamespace(status=status, data=body)


def token(key=GOOGLE_KEY, **changes) -> str:
    now = datetime.now(UTC)
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "g-ana",
        "email": "Ana@Example.com",
        "email_verified": True,
        "iat": now,
        "exp": now + timedelta(hours=1),
        **changes,
    }
    return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "k1"})


def verify(credential, status=200):
    return GoogleVerifier(CLIENT_ID, request=google_keys(status)).verify(credential)


def test_a_good_token_says_who_it_is():
    assert verify(token()) == GoogleIdentity("g-ana", "ana@example.com")


@pytest.mark.parametrize(
    "credential",
    [
        "garbage",
        token(key=OTHER_KEY),
        token(aud="another-app.apps.googleusercontent.com"),
        token(iss="https://evil.example"),
        token(exp=datetime.now(UTC) - timedelta(minutes=5)),
        token(email_verified=False),
    ],
    ids=["garbage", "other key", "other app", "other issuer", "expired", "unverified email"],
)
def test_bad_tokens_are_refused(credential):
    assert verify(credential) is None


def test_no_keys_from_google_is_not_the_same_as_a_bad_token():
    with pytest.raises(GoogleUnavailable):
        verify(token(), status=500)
