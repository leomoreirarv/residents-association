from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi.testclient import TestClient

from app.adapters.api.app import create_app
from app.adapters.auth import sessions as sessions_module
from app.adapters.auth.accounts import Accounts
from app.adapters.auth.sessions import Sessions, fingerprint
from app.application.classify_ticket import ClassifyTicket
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


@pytest.fixture
def accounts(tmp_path):
    accounts = Accounts(str(tmp_path / "app.db"))
    accounts.save(User("ana", Role.COMMITTEE), "ana password")
    accounts.save(User("ben", Role.RESIDENT), "ben password")
    return accounts


@pytest.fixture
def client(accounts, classifier, store):
    budget = TokenBudget(store, 100_000, daily_limit_per_user=100_000)
    app = create_app(ClassifyTicket(classifier, budget), Sessions(accounts, secret=SECRET))
    # https, because the cookie is Secure.
    return TestClient(app, base_url="https://test")


def log_in(client, name="ana", password="ana password"):
    return client.post("/login", json={"name": name, "password": password})


def send_ticket(client):
    return client.post("/ticket", json={"text": "Broken gate"})


def test_ticket_without_login_is_rejected_before_the_model(client, classifier):
    assert send_ticket(client).status_code == 401
    assert classifier.calls == 0


def test_login_gives_access_to_ticket_and_me(client, classifier):
    response = log_in(client)

    assert response.status_code == 200
    assert response.json() == {"name": "ana", "role": "committee"}
    assert client.get("/me").json() == {"name": "ana", "role": "committee"}
    send_ticket(client)
    assert classifier.calls == 1


def test_usage_is_counted_for_the_person_who_is_logged_in(client, store):
    log_in(client, "ben", "ben password")

    send_ticket(client)

    assert [user for _day, user in store.tokens] == ["ben"]


def test_name_ignores_capitals_and_spaces(client):
    assert log_in(client, " Ana ").json() == {"name": "ana", "role": "committee"}


@pytest.mark.parametrize(
    ("name", "password"),
    [("ana", "wrong"), ("nobody", "ana password"), ("ana", "ben password")],
)
def test_wrong_login_gets_the_same_answer_and_no_cookie(client, name, password):
    response = log_in(client, name, password)

    assert response.status_code == 401
    assert response.json() == {"detail": "Wrong name or password."}
    assert "set-cookie" not in response.headers


def test_an_unknown_name_cannot_use_the_dummy_password(client):
    assert log_in(client, "nobody", "not a real password").status_code == 401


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

    accounts.remove("ana")

    assert client.get("/me").status_code == 401


def test_a_new_password_ends_old_sessions(client, accounts):
    log_in(client)

    accounts.save(User("ana", Role.COMMITTEE), "new password")

    assert client.get("/me").status_code == 401


def test_a_resident_has_the_resident_role(client):
    assert log_in(client, "ben", "ben password").json()["role"] == "resident"


def forged(accounts, secret=SECRET, algorithm="HS256", **changes) -> str:
    _user, stored_hash = accounts.find("ana")
    claims = {
        "sub": "ana",
        "pwd": fingerprint(stored_hash),
        "exp": datetime.now(UTC) + timedelta(hours=1),
        **changes,
    }
    claims = {key: value for key, value in claims.items() if value is not None}
    return jwt.encode(claims, secret, algorithm=algorithm)


@pytest.mark.parametrize(
    "changes",
    [
        {"secret": "x" * 32},
        {"secret": "", "algorithm": "none"},
        {"exp": None},
        {"sub": "nobody"},
        {"sub": "ben"},
    ],
    ids=["other secret", "unsigned", "no expiry", "unknown user", "other user"],
)
def test_forged_tokens_are_rejected_before_the_model(client, accounts, classifier, changes):
    client.cookies.set("ra_session", forged(accounts, **changes))

    assert send_ticket(client).status_code == 401
    assert classifier.calls == 0


def test_a_correct_handmade_token_works(client, accounts, classifier):
    # Shows that the test above fails for the right reason.
    client.cookies.set("ra_session", forged(accounts))

    send_ticket(client)

    assert classifier.calls == 1


def test_health_check_page_needs_no_login(client):
    assert client.get("/openapi.json").status_code == 200
