"""The admin area. Real login and real SQLite, only Google is a fake."""

import logging

import pytest
from fastapi.testclient import TestClient

from app.adapters.api.app import create_app
from app.adapters.auth.accounts import Accounts
from app.adapters.auth.google import GoogleIdentity
from app.adapters.auth.sessions import Sessions
from app.application.members import Members
from app.domain.user import Role, User


class FakeGoogle:
    def verify(self, credential: str) -> GoogleIdentity:
        return GoogleIdentity(f"g-{credential}", f"{credential}@example.com")


@pytest.fixture
def accounts(tmp_path):
    accounts = Accounts(str(tmp_path / "app.db"))
    people = {
        "ana": Role.RESIDENT,
        "ben": Role.RESIDENT,
        "charles": Role.CHAIR_PERSON,
        "tina": Role.TREASURER,
        "sam": Role.SECRETARY,
    }
    for name, role in people.items():
        accounts.save(User(f"{name}@example.com", role))
    accounts.set_admin("ana@example.com", True)
    return accounts


@pytest.fixture
def log_in(accounts):
    sessions = Sessions(accounts, FakeGoogle(), secret="s" * 32)
    app = create_app(
        tickets=None,
        sorting=None,
        members=Members(accounts),
        sessions=sessions,
        google_client_id="x",
    )

    def browser(name: str) -> TestClient:
        client = TestClient(app, base_url="https://test")
        if name:
            assert client.post("/login", json={"credential": name}).status_code == 200
        return client

    return browser


def save(client, email, role):
    return client.put("/members", json={"email": email, "role": role})


def remove(client, email):
    return client.post("/members/remove", json={"email": email})


def role_of(accounts, email):
    return {user.email: user.role for user in accounts.all()}.get(email)


@pytest.mark.parametrize("role", ["chair_person", "treasurer", "secretary", "resident"])
def test_an_admin_adds_a_member_who_can_then_log_in(log_in, role):
    response = save(log_in("ana"), " Dora@Example.com ", role)

    new = {"email": "dora@example.com", "role": role, "is_admin": False}
    assert response.status_code == 200
    assert new in response.json()
    assert log_in("dora").get("/me").json() == new


def test_an_admin_changes_a_role_at_once(log_in):
    ben = log_in("ben")

    save(log_in("ana"), "ben@example.com", "treasurer")

    assert ben.get("/me").json()["role"] == "treasurer"


def test_an_admin_removes_a_member_and_their_session(log_in):
    ben = log_in("ben")

    response = remove(log_in("ana"), "ben@example.com")

    assert "ben@example.com" not in [member["email"] for member in response.json()]
    assert ben.get("/me").status_code == 401


@pytest.mark.parametrize(
    ("name", "status"),
    [("ben", 403), ("charles", 403), ("tina", 403), ("sam", 403), ("", 401)],
)
def test_only_an_admin_can_manage_members(log_in, accounts, name, status):
    before = accounts.all()
    client = log_in(name)

    responses = [
        client.get("/members"),
        save(client, f"{name or 'eve'}@example.com", "chair_person"),
        remove(client, "ana@example.com"),
    ]

    assert [r.status_code for r in responses] == [status] * 3
    assert "example.com" not in "".join(r.text for r in responses)
    assert accounts.all() == before


def test_an_admin_cannot_be_removed_here_but_can_get_a_role(log_in, accounts):
    ana = log_in("ana")

    assert remove(ana, "ANA@example.com").status_code == 403
    assert save(ana, "ana@example.com", "chair_person").status_code == 200

    assert User("ana@example.com", Role.CHAIR_PERSON, is_admin=True) in accounts.all()


def test_nobody_becomes_an_admin_here(log_in):
    body = {"email": "ben@example.com", "role": "secretary", "is_admin": True}

    log_in("ana").put("/members", json=body)

    assert log_in("ben").get("/me").json()["is_admin"] is False


@pytest.mark.parametrize(
    "email", ["", "ben", "ben@example", "b en@example.com", "a" * 250 + "@b.co"]
)
def test_typing_mistakes_are_refused(log_in, email):
    assert save(log_in("ana"), email, "secretary").status_code == 422


@pytest.mark.parametrize("role", ["committee", "admin", "", None])
def test_only_the_preset_roles_are_accepted(log_in, accounts, role):
    assert save(log_in("ana"), "ben@example.com", role).status_code == 422
    assert role_of(accounts, "ben@example.com") == "resident"


def test_the_log_has_no_addresses(log_in, caplog):
    caplog.set_level(logging.INFO)
    ana = log_in("ana")

    save(ana, "dora@example.com", "secretary")
    remove(ana, "dora@example.com")

    assert "PUT /members" in caplog.text
    assert "example.com" not in caplog.text
