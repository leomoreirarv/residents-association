"""Tickets through the API. Real login and real SQLite, only Google and the model are fakes.

Every single right is tested in domain/test_access.py.
"""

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
    accounts.save(User("admin@example.com", Role.RESIDENT))
    accounts.set_admin("admin@example.com", True)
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


def send_to(client, role, ticket_id=1):
    return client.put(f"/tickets/{ticket_id}/responsible", json={"responsible": role})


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


def test_a_committee_member_gets_the_tickets_for_their_role_and_their_own(log_in, ben):
    log_in("secretary").post("/ticket", json={"text": "Noise"})  # sent to the treasurer too

    def seen_by(name):
        return [ticket["id"] for ticket in log_in(name).get("/tickets").json()]

    assert seen_by("treasurer") == [2, 1]
    assert seen_by("secretary") == [2]
    assert seen_by("chair_person") == []
    assert seen_by("admin") == [2, 1]
    assert seen_by("ben") == [1]


def test_a_committee_member_cannot_reach_a_ticket_for_another_role(log_in, ben):
    secretary = log_in("secretary")

    hidden = [
        secretary.get("/tickets/1"),
        reply(secretary),
        set_status(secretary, "closed"),
        send_to(secretary, "secretary"),
    ]

    assert [r.status_code for r in hidden] == [404] * 4


def test_a_member_can_only_talk_on_their_own_ticket_for_another_role(log_in):
    secretary = log_in("secretary")
    secretary.post("/ticket", json={"text": "Noise"})

    assert reply(secretary).status_code == 200
    assert set_status(secretary, "closed").status_code == 403
    assert send_to(secretary, "secretary").status_code == 403


@pytest.mark.parametrize(
    ("name", "allowed"), [("ben", False), ("treasurer", True), ("admin", True)]
)
def test_the_answer_says_what_the_user_can_do(log_in, ben, name, allowed):
    client = log_in(name)

    for ticket in (client.get("/tickets").json()[0], client.get("/tickets/1").json()["ticket"]):
        assert (ticket["can_change_status"], ticket["can_forward"]) == (allowed, allowed)


def test_sending_a_ticket_to_another_role_moves_it(log_in, ben):
    treasurer, secretary = log_in("treasurer"), log_in("secretary")

    answer = send_to(treasurer, "secretary")

    # The treasurer cannot see it any more, so there is nothing to answer.
    assert (answer.status_code, answer.content) == (204, b"")
    assert treasurer.get("/tickets/1").status_code == 404
    assert treasurer.get("/tickets").json() == []
    ticket = secretary.get("/tickets/1").json()["ticket"]
    assert ticket["classification"]["ticket_responsible"] == "secretary"
    assert set_status(secretary, "acting").status_code == 200


def test_sending_answers_with_the_ticket_when_it_is_still_visible(log_in, ben):
    log_in("treasurer").post("/ticket", json={"text": "Noise"})

    own = send_to(log_in("treasurer"), "secretary", ticket_id=2)
    by_admin = send_to(log_in("admin"), "secretary")

    assert (own.status_code, by_admin.status_code) == (200, 200)
    assert own.json()["ticket"]["can_forward"] is False
    assert by_admin.json()["ticket"]["can_forward"] is True


@pytest.mark.parametrize("role", ["resident", "admin", "", None])
def test_a_ticket_can_only_be_sent_to_a_committee_role(log_in, ben, role):
    assert send_to(log_in("treasurer"), role).status_code == 422


def test_the_history_shows_the_committee_who_did_what(log_in, ben):
    set_status(log_in("treasurer"), "acting")
    set_status(log_in("treasurer"), "acting")  # the same again is not a change
    send_to(log_in("admin"), "secretary")

    history = log_in("secretary").get("/tickets/1").json()["history"]

    assert [(h["kind"], h["old"], h["new"], h["author"]) for h in history] == [
        (
            "status",
            "new",
            "acting",
            {"email": "treasurer@example.com", "role": "treasurer", "as_admin": False},
        ),
        (
            "responsible",
            "treasurer",
            "secretary",
            {"email": "admin@example.com", "role": "resident", "as_admin": True},
        ),
    ]
    assert all(h["created_at"] for h in history)


def test_the_sender_sees_only_status_changes_and_no_names(log_in, ben):
    set_status(log_in("treasurer"), "acting")
    before = ben.get("/tickets/1").json()
    send_to(log_in("treasurer"), "secretary")

    after = ben.get("/tickets/1").json()

    [change] = after["history"]
    assert (change["kind"], change["old"], change["new"]) == ("status", "new", "acting")
    assert change["author"] is None
    # The time of the last change must not give the forward away.
    assert after["ticket"]["updated_at"] == before["ticket"]["updated_at"]


def test_a_member_who_only_sent_the_ticket_gets_the_same_as_a_resident(log_in):
    secretary = log_in("secretary")
    secretary.post("/ticket", json={"text": "Noise"})
    reply(log_in("treasurer"))
    set_status(log_in("treasurer"), "acting")
    send_to(log_in("treasurer"), "chair_person")

    seen = secretary.get("/tickets/1").json()

    assert [message["author"] for message in seen["messages"]] == [None]
    assert [(h["kind"], h["author"]) for h in seen["history"]] == [("status", None)]


def test_an_admin_with_the_resident_role_signs_as_admin(log_in, ben):
    admin = log_in("admin")
    assert reply(admin).status_code == 200
    assert set_status(admin, "acting").status_code == 200

    [message] = ben.get("/tickets/1").json()["messages"]

    assert (message["as_admin"], message["author"]) == (True, None)
    # Still a role that the page before this version knows.
    assert message["author_role"] == "resident"


def test_an_admin_with_the_resident_role_replies_on_their_own_ticket_as_a_resident(log_in):
    admin = log_in("admin")
    admin.post("/ticket", json={"text": "Noise"})
    assert reply(admin).status_code == 200
    assert set_status(admin, "acting").status_code == 200
    assert send_to(admin, "secretary").status_code == 200

    seen = admin.get("/tickets/1").json()

    assert [message["as_admin"] for message in seen["messages"]] == [False]
    assert [(h["kind"], h["author"]["as_admin"]) for h in seen["history"]] == [
        ("status", True),
        ("responsible", True),
    ]


def test_a_resident_sees_only_their_own_tickets(log_in, ben):
    cleo = log_in("cleo")

    assert cleo.get("/tickets").json() == []
    hidden, missing = (
        [
            cleo.get(f"/tickets/{ticket_id}"),
            reply(cleo, ticket_id=ticket_id),
            set_status(cleo, "closed", ticket_id),
            send_to(cleo, "secretary", ticket_id),
        ]
        for ticket_id in (1, 9)
    )
    assert [r.status_code for r in hidden + missing] == [404] * 8
    # A hidden ticket looks exactly like one that does not exist.
    assert [r.json() for r in hidden] == [r.json() for r in missing]
    assert ben.get("/tickets/1").json()["messages"] == []


@pytest.mark.parametrize("status", CHOICES)
def test_a_resident_follows_the_status_but_cannot_change_it(log_in, ben, status):
    assert set_status(ben, status).status_code == 403
    assert send_to(ben, "secretary").status_code == 403
    assert ben.get("/tickets/1").json()["ticket"]["status"] == "new"

    assert set_status(log_in("treasurer"), status).status_code == 200

    assert ben.get("/tickets/1").json()["ticket"]["status"] == status
    assert ben.get("/tickets").json()[0]["status"] == status


@pytest.mark.parametrize("status", ["new", "done", "", None])
def test_other_statuses_are_refused(log_in, ben, status):
    assert set_status(log_in("treasurer"), status).status_code == 422


def test_both_sides_reply_on_the_same_ticket(log_in, ben):
    treasurer = log_in("treasurer")
    reply(treasurer, "Which gate?")
    reply(ben, "The north one.")

    seen_by_ben = ben.get("/tickets/1").json()["messages"]
    seen_by_treasurer = treasurer.get("/tickets/1").json()["messages"]

    assert [(m["text"], m["author_role"], m["mine"]) for m in seen_by_ben] == [
        ("Which gate?", "treasurer", False),
        ("The north one.", "resident", True),
    ]
    # Residents do not get the private address of a committee member.
    assert [m["author"] for m in seen_by_ben] == [None, "ben@example.com"]
    assert [m["author"] for m in seen_by_treasurer] == ["treasurer@example.com", "ben@example.com"]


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
        send_to(nobody, "secretary"),
        reply(nobody),
    ]
    assert [r.status_code for r in responses] == [401] * 5
