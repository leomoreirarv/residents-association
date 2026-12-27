import pytest

from app import accounts as command
from app.adapters.auth.accounts import Accounts
from app.adapters.auth.google import GoogleIdentity
from app.adapters.database import connect
from app.domain.user import Role, User


@pytest.fixture
def path(tmp_path, monkeypatch):
    path = str(tmp_path / "app.db")
    monkeypatch.setenv("DATABASE_PATH", path)
    return path


def test_approves_residents_and_committee_members(path, capsys):
    command.main(["add", "Ben@Example.com"])
    command.main(["add", "ana@example.com", "--role", "secretary"])

    assert Accounts(path).all() == [
        User("ben@example.com", Role.RESIDENT),
        User("ana@example.com", Role.SECRETARY),
    ]
    command.main(["list"])
    assert "secretary            ana@example.com" in capsys.readouterr().out


def test_adding_again_changes_the_role_and_keeps_the_google_account(path):
    command.main(["add", "ana@example.com"])
    Accounts(path).log_in(GoogleIdentity("g-ana", "ana@example.com"))

    command.main(["add", "ana@example.com", "--role", "secretary"])

    assert Accounts(path).by_google_id("g-ana") == User("ana@example.com", Role.SECRETARY)


def test_adding_again_without_a_role_keeps_the_role(path, capsys):
    command.main(["add", "ana@example.com", "--role", "secretary"])

    command.main(["add", "ana@example.com"])

    assert Accounts(path).all() == [User("ana@example.com", Role.SECRETARY)]
    assert capsys.readouterr().out.endswith("ana@example.com can log in (secretary).\n")


def test_removes_an_address(path):
    command.main(["add", "ana@example.com"])

    command.main(["remove", "ana@example.com"])

    assert Accounts(path).all() == []
    with pytest.raises(SystemExit):
        command.main(["remove", "ana@example.com"])


@pytest.mark.parametrize("email", ["", "ana", "ana@example", "ana maria@example.com"])
def test_rejects_typing_mistakes(path, email):
    with pytest.raises(SystemExit):
        command.main(["add", email])


@pytest.mark.parametrize("role", ["chair_person", "treasurer", "secretary"])
def test_gives_each_committee_role(path, role):
    command.main(["add", "ana@example.com", "--role", role])

    [ana] = Accounts(path).all()
    assert ana.role == role


def test_moves_a_member_to_another_role(path):
    command.main(["add", "ana@example.com", "--role", "secretary"])
    Accounts(path).log_in(GoogleIdentity("g-ana", "ana@example.com"))

    command.main(["add", "ana@example.com", "--role", "chair_person"])

    assert Accounts(path).by_google_id("g-ana").role is Role.CHAIR_PERSON


def test_rejects_an_unknown_role(path):
    with pytest.raises(SystemExit):
        command.main(["add", "ana@example.com", "--role", "committee"])
    assert Accounts(path).all() == []


def test_makes_an_admin_and_takes_it_back(path, capsys):
    command.main(["add", "ana@example.com"])

    command.main(["admin", "ana@example.com"])
    # A new role does not touch the admin permission.
    command.main(["add", "ana@example.com", "--role", "treasurer"])
    assert Accounts(path).all() == [User("ana@example.com", Role.TREASURER, is_admin=True)]
    command.main(["list"])
    assert "treasurer     admin  ana@example.com" in capsys.readouterr().out

    command.main(["admin", "ana@example.com", "--off"])
    assert not Accounts(path).all()[0].is_admin


def test_an_unknown_address_cannot_be_an_admin(path):
    with pytest.raises(SystemExit):
        command.main(["admin", "eve@example.com"])


def test_upgrades_a_database_from_before_the_named_roles(path):
    with connect(path) as db:
        db.execute(
            "CREATE TABLE accounts "
            "(email TEXT PRIMARY KEY, role TEXT NOT NULL, google_id TEXT UNIQUE)"
        )
        db.execute("INSERT INTO accounts VALUES ('ana@example.com', 'committee', 'g-ana')")

    # Nobody gets more access by accident: no named role and no admin permission.
    assert Accounts(path).by_google_id("g-ana") == User("ana@example.com", Role.RESIDENT)

    command.main(["admin", "ana@example.com"])
    assert Accounts(path).by_google_id("g-ana").is_admin
