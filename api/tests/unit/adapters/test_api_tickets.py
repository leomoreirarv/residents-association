"""Who can see and do what. Real login and real SQLite, only Google and the model are fakes."""

import pytest
from fastapi.testclient import TestClient

from app.adapters.api.app import create_app
from app.adapters.auth.accounts import Accounts
from app.adapters.auth.google import GoogleIdentity
from app.adapters.auth.sessions import Sessions
from app.adapters.tickets.sqlite_store import SqliteTicketStore
from app.application.classify_ticket import ClassifyTicket
from app.application.members import Members
from app.application.ports import ClassifierAnswer
from app.application.tickets import Tickets
from app.application.token_budget import TokenBudget
from app.domain.errors import ClassificationFailed
from app.domain.ticket import CardType, Priority, Responsible, Sentiment, TicketClassification
from app.domain.usage import TokenUsage
from app.domain.user import Role, User
from tests.unit.fakes import InMemoryUsageStore

COMMITTEE = ["chair_person", "treasurer", "secretary"]
CHOICES = ["under_review", "acting", "postponed", "rejected", "closed"]


class FakeModel:
    works = True

    def classify(self, text: str) -> ClassifierAnswer:
        if not self.works:
            raise ClassificationFailed("fake")
        result = TicketClassification(
            priority=Priority.HIGH,
            summary=f"About: {text}",
            responsible=Responsible.TREASURER,
            sentiment=Sentiment.LOW,
            card_type=CardType.URGENT,
            reply="Thank you.",
        )
        return ClassifierAnswer(result, TokenUsage(1, 1))


class FakeGoogle:
    def verify(self, credential: str) -> GoogleIdentity:
        return GoogleIdentity(f"g-{credential}", f"{credential}@example.com")


@pytest.fixture
def model():
    return FakeModel()


@pytest.fixture
def log_in(tmp_path, model):
    """log_in("ben") gives a browser where Ben is logged in."""
    path = str(tmp_path / "app.db")
    accounts = Accounts(path)
    for name in ("ben", "cleo"):
        accounts.save(User(f"{name}@example.com", Role.RESIDENT))
    for role in COMMITTEE:
        accounts.save(User(f"{role}@example.com", Role(role)))
    budget = TokenBudget(InMemoryUsageStore(), 100_000, daily_limit_per_user=100_000)
    app = create_app(
        Tickets(ClassifyTicket(model, budget), SqliteTicketStore(path)),
        Members(accounts),
        Sessions(accounts, FakeGoogle(), secret="s" * 32),
        google_client_id="x",
    )

    def browser(name: str) -> TestClient:
        client = TestClient(app, base_url="https://test")
        assert client.post("/login", json={"credential": name}).status_code == 200
        return client

    browser.logged_out = TestClient(app, base_url="https://test")
    return browser


@pytest.fixture
def ben(log_in):
    """A resident with one ticket, number 1."""
    client = log_in("ben")
    assert client.post("/ticket", json={"text": "  Broken gate "}).status_code == 200
    return client


def set_status(client, status, ticket_id=1):
    return client.put(f"/tickets/{ticket_id}/status", json={"status": status})


def reply(client, text="Hello", ticket_id=1):
    return client.post(f"/tickets/{ticket_id}/messages", json={"text": text})


def test_a_sent_ticket_is_saved_as_new(ben):
    [ticket] = ben.get("/tickets").json()

    assert ticket["id"] == 1
    assert ticket["status"] == "new"
    assert ticket["text"] == "Broken gate"
    assert ticket["created_by"] == "ben@example.com"
    assert ticket["mine"] is True
    assert ticket["classification"]["ticket_summary"] == "About: Broken gate"


def test_a_failed_ticket_is_not_saved(log_in, model):
    model.works = False
    client = log_in("ben")

    assert client.post("/ticket", json={"text": "Broken gate"}).status_code == 502

    assert client.get("/tickets").json() == []


@pytest.mark.parametrize("role", COMMITTEE)
def test_every_committee_role_sees_all_tickets_and_can_act(log_in, ben, role):
    log_in("cleo").post("/ticket", json={"text": "Noise"})
    member = log_in(role)

    assert [t["created_by"] for t in member.get("/tickets").json()] == [
        "cleo@example.com",
        "ben@example.com",
    ]
    assert member.get("/tickets/1").status_code == 200
    assert set_status(member, "acting").json()["ticket"]["status"] == "acting"
    assert reply(member).status_code == 200


def test_a_resident_sees_only_their_own_tickets(log_in, ben):
    cleo = log_in("cleo")

    assert cleo.get("/tickets").json() == []
    hidden = [cleo.get("/tickets/1"), reply(cleo), set_status(cleo, "closed")]
    missing = [cleo.get("/tickets/9"), reply(cleo, ticket_id=9), set_status(cleo, "closed", 9)]
    assert [r.status_code for r in hidden + missing] == [404] * 6
    # A hidden ticket looks exactly like one that does not exist.
    assert [r.json() for r in hidden] == [r.json() for r in missing]
    assert ben.get("/tickets/1").json()["messages"] == []


@pytest.mark.parametrize("status", CHOICES)
def test_a_resident_follows_the_status_but_cannot_change_it(log_in, ben, status):
    assert set_status(ben, status).status_code == 403
    assert ben.get("/tickets/1").json()["ticket"]["status"] == "new"

    assert set_status(log_in("secretary"), status).status_code == 200

    assert ben.get("/tickets/1").json()["ticket"]["status"] == status
    assert ben.get("/tickets").json()[0]["status"] == status


@pytest.mark.parametrize("status", ["new", "done", "", None])
def test_other_statuses_are_refused(log_in, ben, status):
    assert set_status(log_in("secretary"), status).status_code == 422


def test_both_sides_reply_on_the_same_ticket(log_in, ben):
    secretary = log_in("secretary")
    reply(secretary, "Which gate?")
    reply(ben, "The north one.")

    seen_by_ben = ben.get("/tickets/1").json()["messages"]
    seen_by_treasurer = log_in("treasurer").get("/tickets/1").json()["messages"]

    assert [(m["text"], m["author_role"], m["mine"]) for m in seen_by_ben] == [
        ("Which gate?", "secretary", False),
        ("The north one.", "resident", True),
    ]
    # Residents do not get the private address of a committee member.
    assert [m["author"] for m in seen_by_ben] == [None, "ben@example.com"]
    assert [m["author"] for m in seen_by_treasurer] == ["secretary@example.com", "ben@example.com"]


@pytest.mark.parametrize("text", ["", " \n", "a" * 2001])
def test_blank_and_too_long_replies_are_refused(ben, text):
    assert reply(ben, text).status_code == 422
    assert ben.get("/tickets/1").json()["messages"] == []


@pytest.mark.parametrize("ticket_id", ["0", "-1", "abc", "9" * 30])
def test_strange_ticket_numbers_are_refused(ben, ticket_id):
    assert ben.get(f"/tickets/{ticket_id}").status_code == 422


def test_nothing_works_without_a_login(log_in, ben):
    nobody = log_in.logged_out

    responses = [
        nobody.get("/tickets"),
        nobody.get("/tickets/1"),
        set_status(nobody, "closed"),
        reply(nobody),
    ]
    assert [r.status_code for r in responses] == [401] * 4
