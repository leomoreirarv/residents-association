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


def add(client, email, role):
    return client.post("/members", json={"email": email, "role": role})


def set_role(client, email, role):
    return client.put("/members", json={"email": email, "role": role})


def remove(client, email):
    return client.post("/members/remove", json={"email": email})


def role_of(accounts, email):
    return {user.email: user.role for user in accounts.all()}.get(email)


@pytest.mark.parametrize("role", ["chair_person", "treasurer", "secretary", "resident"])
def test_an_admin_adds_a_member_who_can_then_log_in(log_in, role):
    response = add(log_in("ana"), " Dora@Example.com ", role)

    new = {"email": "dora@example.com", "role": role, "is_admin": False}
    assert response.status_code == 200
    assert new in response.json()
    assert log_in("dora").get("/me").json() == new


def test_an_admin_changes_a_role_at_once(log_in):
    ben = log_in("ben")

    set_role(log_in("ana"), "BEN@example.com", "treasurer")

    assert ben.get("/me").json()["role"] == "treasurer"


def test_adding_an_address_twice_changes_nothing(log_in, accounts):
    before = accounts.all()
    ana = log_in("ana")

    # Also not the role of an admin, and not when it is written in another way.
    answers = [add(ana, email, "secretary") for email in ("Tina@example.com", "ana@example.com")]

    assert [answer.status_code for answer in answers] == [409, 409]
    assert accounts.all() == before


def test_a_new_role_does_not_bring_back_a_removed_person(log_in, accounts):
    ana = log_in("ana")
    remove(ana, "ben@example.com")

    assert set_role(ana, "ben@example.com", "treasurer").status_code == 404
    assert role_of(accounts, "ben@example.com") is None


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
        add(client, "eve@example.com", "chair_person"),
        set_role(client, f"{name or 'ben'}@example.com", "chair_person"),
        remove(client, "ana@example.com"),
    ]

    assert [r.status_code for r in responses] == [status] * 4
    assert "example.com" not in "".join(r.text for r in responses)
    assert accounts.all() == before


def test_an_admin_cannot_be_removed_here_but_can_get_a_role(log_in, accounts):
    ana = log_in("ana")

    assert remove(ana, "ANA@example.com").status_code == 403
    assert set_role(ana, "ana@example.com", "chair_person").status_code == 200

    assert User("ana@example.com", Role.CHAIR_PERSON, is_admin=True) in accounts.all()


def test_nobody_becomes_an_admin_here(log_in):
    body = {"email": "ben@example.com", "role": "secretary", "is_admin": True}

    ana = log_in("ana")
    ana.put("/members", json=body)
    ana.post("/members", json={**body, "email": "dora@example.com"})

    for name in ("ben", "dora"):
        assert log_in(name).get("/me").json()["is_admin"] is False


@pytest.mark.parametrize(
    "email",
    ["", "ben", "ben@example", "b en@example.com", "ben\u200b@example.com", "a" * 250 + "@b.co"],
)
def test_typing_mistakes_are_refused(log_in, email):
    ana = log_in("ana")

    assert add(ana, email, "secretary").status_code == 422
    assert set_role(ana, email, "secretary").status_code == 422


def test_an_old_address_with_an_invisible_character_can_be_removed(log_in, accounts):
    # Older versions accepted it.
    accounts.save(User("dora\u200b@example.com", Role.RESIDENT))

    assert remove(log_in("ana"), "dora\u200b@example.com").status_code == 200
    assert role_of(accounts, "dora\u200b@example.com") is None


@pytest.mark.parametrize("role", ["committee", "admin", "", None])
def test_only_the_preset_roles_are_accepted(log_in, accounts, role):
    ana = log_in("ana")

    assert add(ana, "dora@example.com", role).status_code == 422
    assert set_role(ana, "ben@example.com", role).status_code == 422
    assert role_of(accounts, "ben@example.com") == "resident"


def test_the_log_has_no_addresses(log_in, caplog):
    caplog.set_level(logging.INFO)
    ana = log_in("ana")

    add(ana, "dora@example.com", "secretary")
    assert add(ana, "dora@example.com", "secretary").status_code == 409
    set_role(ana, "dora@example.com", "treasurer")
    remove(ana, "dora@example.com")

    assert "PUT /members" in caplog.text
    assert "example.com" not in caplog.text
