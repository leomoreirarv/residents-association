import pytest

from app import accounts as command
from app.adapters.auth.accounts import Accounts
from app.adapters.auth.google import GoogleIdentity
from app.domain.user import Role, User


@pytest.fixture
def path(tmp_path, monkeypatch):
    path = str(tmp_path / "app.db")
    monkeypatch.setenv("DATABASE_PATH", path)
    return path


def test_approves_residents_and_committee_members(path, capsys):
    command.main(["add", "Ben@Example.com"])
    command.main(["add", "ana@example.com", "--committee"])

    assert Accounts(path).all() == [
        User("ana@example.com", Role.COMMITTEE),
        User("ben@example.com", Role.RESIDENT),
    ]
    command.main(["list"])
    assert "committee     ana@example.com" in capsys.readouterr().out


def test_adding_again_changes_the_role_and_keeps_the_google_account(path):
    command.main(["add", "ana@example.com"])
    Accounts(path).log_in(GoogleIdentity("g-ana", "ana@example.com"))

    command.main(["add", "ana@example.com", "--committee"])

    assert Accounts(path).by_google_id("g-ana") == User("ana@example.com", Role.COMMITTEE)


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


@pytest.mark.parametrize("role", ["chair_person", "treasurer", "secretary", "committee"])
def test_gives_each_committee_role(path, role):
    command.main(["add", "ana@example.com", "--role", role])

    [ana] = Accounts(path).all()
    assert ana.role == role
    assert ana.role.is_committee


def test_moves_a_committee_account_to_a_named_role(path):
    command.main(["add", "ana@example.com", "--committee"])
    Accounts(path).log_in(GoogleIdentity("g-ana", "ana@example.com"))

    command.main(["add", "ana@example.com", "--role", "chair_person"])

    assert Accounts(path).by_google_id("g-ana").role is Role.CHAIR_PERSON


def test_rejects_an_unknown_role(path):
    with pytest.raises(SystemExit):
        command.main(["add", "ana@example.com", "--role", "king"])
    assert Accounts(path).all() == []
