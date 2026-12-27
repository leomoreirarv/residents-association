from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient

from app.adapters.api.app import create_app
from app.adapters.auth import sessions as sessions_module
from app.adapters.auth.accounts import Accounts
from app.adapters.auth.google import GoogleIdentity, GoogleUnavailable
from app.adapters.auth.sessions import Sessions
from app.adapters.tickets.sqlite_store import SqliteTicketStore
from app.application.classify_ticket import ClassifyTicket
from app.application.members import Members
from app.application.sort_tickets import SortTickets
from app.application.tickets import Tickets
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed
from app.domain.user import Role, User
from tests.unit.fakes import InMemoryUsageStore

SECRET = "s" * 32


class CountingClassifier:
    """Fails every call, so a test only has to look at the number of calls."""

    def __init__(self) -> None:
        self.calls = 0

    def classify(self, text: str):
        self.calls += 1
        raise ClassificationFailed("fake")


@pytest.fixture
def classifier():
    return CountingClassifier()


@pytest.fixture
def store():
    return InMemoryUsageStore()


class FakeGoogle:
    """Accepts credentials like "g-ana ana@example.com". The real check is in test_google.py."""

    available = True

    def verify(self, credential: str) -> GoogleIdentity | None:
        if not self.available:
            raise GoogleUnavailable
        parts = credential.split()
        return GoogleIdentity(*parts) if len(parts) == 2 else None


ANA = "g-ana ana@example.com"
BEN = "g-ben ben@example.com"


@pytest.fixture
def google():
    return FakeGoogle()


@pytest.fixture
def accounts(tmp_path):
    accounts = Accounts(str(tmp_path / "app.db"))
    accounts.save(User("ana@example.com", Role.SECRETARY))
    accounts.save(User("ben@example.com", Role.RESIDENT))
    return accounts


@pytest.fixture
def client(accounts, google, classifier, store, tmp_path):
    budget = TokenBudget(store, 100_000, daily_limit_per_user=100_000)
    tickets = SqliteTicketStore(str(tmp_path / "app.db"))
    app = create_app(
        Tickets(tickets, daily_limit_per_user=100),
        SortTickets(ClassifyTicket(classifier, budget), tickets),
        Members(accounts),
        Sessions(accounts, google, secret=SECRET),
        google_client_id="ours.apps.googleusercontent.com",
    )
    # https, because the cookie is Secure.
    return TestClient(app, base_url="https://test")


def log_in(client, credential=ANA):
    return client.post("/login", json={"credential": credential})


def send_ticket(client):
    return client.post("/ticket", json={"text": "Broken gate"})


def test_ticket_without_login_is_rejected_before_the_model(client, classifier):
    assert send_ticket(client).status_code == 401
    assert classifier.calls == 0


def test_login_gives_access_to_ticket_and_me(client, classifier):
    response = log_in(client)

    assert response.status_code == 200
    assert response.json() == {"email": "ana@example.com", "role": "secretary", "is_admin": False}
    assert client.get("/me").json() == {
        "email": "ana@example.com",
        "role": "secretary",
        "is_admin": False,
    }
    send_ticket(client)
    assert classifier.calls == 1


def test_usage_is_counted_for_the_person_who_is_logged_in(client, store):
    log_in(client, BEN)

    send_ticket(client)

    assert [user for _day, user in store.tokens] == ["ben@example.com"]


def test_invalid_google_token_is_refused(client):
    response = log_in(client, "garbage")

    assert response.status_code == 401
    assert "set-cookie" not in response.headers


def test_an_address_that_is_not_approved_is_refused(client):
    response = log_in(client, "g-eve eve@example.com")

    assert response.status_code == 403
    assert "set-cookie" not in response.headers


def test_google_down_is_reported_as_unavailable(client, google):
    google.available = False

    assert log_in(client).status_code == 503


def test_an_address_belongs_to_the_first_google_account_that_used_it(client):
    log_in(client, "g-ana ana@example.com")

    assert log_in(client, "g-new-owner ana@example.com").status_code == 403


def test_a_person_can_change_their_address_at_google(client):
    log_in(client, "g-ana ana@example.com")

    response = log_in(client, "g-ana ana.new@example.com")

    # Still the same account, under the address the committee approved.
    assert response.json()["email"] == "ana@example.com"


def test_page_gets_the_client_id_without_a_login(client):
    assert client.get("/config").json() == {"google_client_id": "ours.apps.googleusercontent.com"}


def test_cookie_is_protected(client):
    cookie = log_in(client).headers["set-cookie"].lower()

    for flag in ("httponly", "secure", "samesite=strict", "max-age=28800"):
        assert flag in cookie


def test_logout_removes_the_cookie(client):
    log_in(client)

    assert client.post("/logout").status_code == 204

    assert client.get("/me").status_code == 401


def test_expired_token_is_rejected(client, classifier, monkeypatch):
    monkeypatch.setattr(sessions_module, "SESSION_LENGTH", timedelta(seconds=-1))
    log_in(client)

    assert send_ticket(client).status_code == 401
    assert classifier.calls == 0


def test_removing_a_person_ends_their_session(client, accounts):
    log_in(client)

    accounts.remove("ana@example.com")

    assert client.get("/me").status_code == 401


def test_a_new_role_works_without_a_new_login(client, accounts):
    log_in(client)

    accounts.save(User("ana@example.com", Role.RESIDENT))

    assert client.get("/me").json()["role"] == "resident"


def test_a_resident_has_the_resident_role(client):
    assert log_in(client, BEN).json()["role"] == "resident"


def forged(secret=SECRET, algorithm="HS256", **changes) -> str:
    claims = {"sub": "g-ana", "exp": datetime.now(UTC) + timedelta(hours=1), **changes}
    claims = {key: value for key, value in claims.items() if value is not None}
    return jwt.encode(claims, secret, algorithm=algorithm)


@pytest.mark.parametrize(
    "token",
    [
        forged(secret="x" * 32),
        forged(secret="", algorithm="none"),
        forged(exp=None),
        forged(sub="g-nobody"),
    ],
    ids=["other secret", "unsigned", "no expiry", "unknown user"],
)
def test_forged_tokens_are_rejected_before_the_model(client, classifier, token):
    log_in(client)  # so that g-ana exists
    client.cookies.clear()
    client.cookies.set("ra_session", token)

    assert send_ticket(client).status_code == 401
    assert classifier.calls == 0


def test_a_correct_handmade_token_works(client, classifier):
    # Shows that the test above fails for the right reason.
    log_in(client)
    client.cookies.clear()
    client.cookies.set("ra_session", forged())

    send_ticket(client)

    assert classifier.calls == 1


def test_health_check_page_needs_no_login(client):
    assert client.get("/openapi.json").status_code == 200
