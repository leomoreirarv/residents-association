import pytest

from app import accounts as command
from app.adapters.auth.accounts import Accounts
from app.domain.user import Role, User


@pytest.fixture
def path(tmp_path, monkeypatch):
    path = str(tmp_path / "app.db")
    monkeypatch.setenv("DATABASE_PATH", path)
    return path


def type_passwords(monkeypatch, *passwords):
    remaining = iter(passwords)
    monkeypatch.setattr(command, "getpass", lambda _prompt: next(remaining))


def add(monkeypatch, *args, password="a long password"):
    type_passwords(monkeypatch, password, password)
    command.main(["add", *args])


def test_adds_residents_and_committee_members(path, monkeypatch, capsys):
    add(monkeypatch, "House12")
    add(monkeypatch, "ana", "--committee")

    assert Accounts(path).all() == [User("ana", Role.COMMITTEE), User("house12", Role.RESIDENT)]
    assert Accounts(path).password_matches("house12", "a long password")

    command.main(["list"])
    assert "committee   ana" in capsys.readouterr().out


def test_adding_again_replaces_the_password(path, monkeypatch):
    add(monkeypatch, "ana")
    add(monkeypatch, "ana", password="another password")

    assert not Accounts(path).password_matches("ana", "a long password")
    assert Accounts(path).password_matches("ana", "another password")


def test_removes_an_account(path, monkeypatch):
    add(monkeypatch, "ana")

    command.main(["remove", "ana"])

    assert Accounts(path).all() == []
    with pytest.raises(SystemExit):
        command.main(["remove", "ana"])


@pytest.mark.parametrize("passwords", [("short",), ("a long password", "another password")])
def test_rejects_short_or_different_passwords(path, monkeypatch, passwords):
    type_passwords(monkeypatch, *passwords)

    with pytest.raises(SystemExit):
        command.main(["add", "ana"])

    assert Accounts(path).all() == []


@pytest.mark.parametrize("name", ["", "ana maria", "ana@example.com", "-x"])
def test_rejects_bad_names(path, name):
    with pytest.raises(SystemExit):
        command.main(["add", name])


def test_the_file_does_not_hold_the_password(path, monkeypatch):
    add(monkeypatch, "ana")

    with open(path, "rb") as file:
        assert b"a long password" not in file.read()
