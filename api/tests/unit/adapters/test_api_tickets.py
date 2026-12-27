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
from app.application.sort_tickets import SortTickets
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
            sentiment=Sentiment.LOW,
            card_type=CardType.URGENT,
        )
        return ClassifierAnswer(result, Responsible.TREASURER, TokenUsage(1, 1))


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
    store = SqliteTicketStore(path)
    app = create_app(
        Tickets(store, daily_limit_per_user=100),
        SortTickets(ClassifyTicket(model, budget), store),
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


def change(client, ticket_id=1, **values):
    return client.patch(f"/tickets/{ticket_id}", json=values)


def reply(client, text="Hello", ticket_id=1):
    return client.post(f"/tickets/{ticket_id}/messages", json={"text": text})


def test_a_sent_ticket_is_saved_as_new(ben):
    [ticket] = ben.get("/tickets").json()

    assert ticket["id"] == 1
    assert ticket["status"] == "new"
    assert ticket["text"] == "Broken gate"


def test_the_people_who_handle_a_ticket_get_everything(log_in, ben):
    [ticket] = log_in("treasurer").get("/tickets").json()

    assert ticket["view"] == "handler"
    assert (ticket["created_by"], ticket["mine"]) == ("ben@example.com", False)
    assert ticket["responsible"] == "treasurer"
    assert ticket["classification"] == {
        "priority": "high",
        "summary": "About: Broken gate",
        "sentiment": "low",
        "card_type": "urgent",
    }


def test_the_sender_gets_no_hidden_value_in_any_answer(log_in, ben):
    """Looks at the raw text of the answers, so a new field with a new name is found too."""
    treasurer, admin = log_in("treasurer"), log_in("admin")
    reply(treasurer, "Which gate?")
    reply(admin, "We will look.")
    set_status(treasurer, "acting")
    send_to(treasurer, "secretary")

    answers = [
        ben.post("/ticket", json={"text": "Second"}),
        ben.get("/tickets"),
        ben.get("/tickets/1"),
        reply(ben, "The north one."),
    ]

    hidden = [
        *("high", "urgent", "low", "About:"),  # what the model said
        *("treasurer", "secretary", "chair", "admin", "resident", "@example.com"),  # who
        *("priority", "summary", "sentiment", "card", "responsible", "role", "author"),
        *("classification", "can_", "forward"),
    ]
    for answer in answers:
        assert answer.status_code == 200
        assert [value for value in hidden if value in answer.text] == []


def test_the_sender_gets_exactly_these_fields(log_in, ben):
    treasurer = log_in("treasurer")
    reply(treasurer, "Which gate?")
    set_status(treasurer, "acting")

    detail = ben.get("/tickets/1").json()

    assert set(detail) == {"ticket", "messages", "history"}
    ticket_fields = {"view", "id", "status", "text", "created_at", "updated_at"}
    assert set(detail["ticket"]) == set(ben.get("/tickets").json()[0]) == ticket_fields
    assert set(detail["messages"][0]) == {"by", "text", "created_at"}
    assert set(detail["history"][0]) == {"by", "new", "created_at"}


def test_only_an_admin_and_the_sender_see_a_ticket_that_is_not_sorted(log_in, model):
    model.works = False
    ben = log_in("ben")
    ben.post("/ticket", json={"text": "Broken gate"})

    assert [ticket["id"] for ticket in ben.get("/tickets").json()] == [1]
    assert log_in("treasurer").get("/tickets").json() == []
    assert log_in("treasurer").get("/tickets/1").status_code == 404
    [ticket] = log_in("admin").get("/tickets").json()
    assert (ticket["responsible"], ticket["classification"]) == (None, None)
    assert ticket["can_forward"] is True


def test_an_admin_gives_a_ticket_that_is_not_sorted_to_a_role(log_in, model):
    model.works = False
    log_in("ben").post("/ticket", json={"text": "Broken gate"})

    answer = send_to(log_in("admin"), "secretary")

    assert answer.json()["ticket"]["responsible"] == "secretary"
    seen = log_in("secretary").get("/tickets/1").json()
    assert (seen["ticket"]["classification"], seen["ticket"]["can_change_status"]) == (None, True)
    assert [(h["old"], h["new"]) for h in seen["history"]] == [("not_sorted", "secretary")]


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
    ("name", "view"), [("ben", "sender"), ("treasurer", "handler"), ("admin", "handler")]
)
def test_the_answer_says_what_the_user_can_do(log_in, ben, name, view):
    client = log_in(name)

    for ticket in (client.get("/tickets").json()[0], client.get("/tickets/1").json()["ticket"]):
        assert ticket["view"] == view
        if view == "handler":
            assert (ticket["can_change_status"], ticket["can_forward"]) == (True, True)


def test_sending_a_ticket_to_another_role_moves_it(log_in, ben):
    treasurer, secretary = log_in("treasurer"), log_in("secretary")

    answer = send_to(treasurer, "secretary")

    # The treasurer cannot see it any more, so there is nothing to answer.
    assert (answer.status_code, answer.content) == (204, b"")
    assert treasurer.get("/tickets/1").status_code == 404
    assert treasurer.get("/tickets").json() == []
    ticket = secretary.get("/tickets/1").json()["ticket"]
    assert ticket["responsible"] == "secretary"
    assert set_status(secretary, "acting").status_code == 200


def test_sending_answers_with_the_ticket_when_it_is_still_visible(log_in, ben):
    log_in("treasurer").post("/ticket", json={"text": "Noise"})

    own = send_to(log_in("treasurer"), "secretary", ticket_id=2)
    by_admin = send_to(log_in("admin"), "secretary")

    assert (own.status_code, by_admin.status_code) == (200, 200)
    assert own.json()["ticket"]["view"] == "sender"
    assert by_admin.json()["ticket"]["can_forward"] is True


def test_one_call_changes_the_status_and_the_role(log_in, ben):
    answer = change(log_in("treasurer"), status="acting", responsible="secretary")

    assert (answer.status_code, answer.content) == (204, b"")
    seen = log_in("secretary").get("/tickets/1").json()
    assert (seen["ticket"]["status"], seen["ticket"]["responsible"]) == ("acting", "secretary")
    assert [h["new"] for h in seen["history"]] == ["acting", "secretary"]


def test_a_value_that_is_missing_stays_as_it_is(log_in, ben):
    admin = log_in("admin")

    def values(answer):
        ticket = answer.json()["ticket"]
        return answer.status_code, ticket["status"], ticket["responsible"]

    assert values(change(admin, status="acting")) == (200, "acting", "treasurer")
    assert values(change(admin, responsible="secretary")) == (200, "acting", "secretary")
    assert values(change(admin)) == (200, "acting", "secretary")


@pytest.mark.parametrize(
    "values",
    [
        {"status": "new", "responsible": "secretary"},
        {"status": "acting", "responsible": "resident"},
        {"status": "done"},
        {"status": "acting", "role": "secretary"},
    ],
)
def test_when_one_value_is_wrong_nothing_changes(log_in, ben, values):
    treasurer = log_in("treasurer")

    assert change(treasurer, **values).status_code == 422

    seen = treasurer.get("/tickets/1").json()
    assert (seen["ticket"]["status"], seen["history"]) == ("new", [])


def test_only_the_people_who_handle_a_ticket_can_change_it(log_in, ben):
    for values in ({"status": "acting"}, {"responsible": "secretary"}):
        assert change(ben, **values).status_code == 403
        assert change(log_in("cleo"), **values).status_code == 404
        assert change(log_in("secretary"), **values).status_code == 404
        assert change(log_in.logged_out, **values).status_code == 401


@pytest.mark.parametrize("role", ["resident", "admin", "", None])
def test_a_ticket_can_only_be_sent_to_a_committee_role(log_in, ben, role):
    assert send_to(log_in("treasurer"), role).status_code == 422


def test_the_history_shows_the_committee_who_did_what(log_in, ben):
    set_status(log_in("treasurer"), "acting")
    set_status(log_in("treasurer"), "acting")  # the same again is not a change
    send_to(log_in("admin"), "secretary")

    history = log_in("secretary").get("/tickets/1").json()["history"]

    assert [h["mine"] for h in history] == [False, False]
    assert [h["mine"] for h in log_in("admin").get("/tickets/1").json()["history"]] == [False, True]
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
    assert change["new"] == "acting"
    assert change["by"] == "committee"
    # The time of the last change must not give the forward away.
    assert after["ticket"]["updated_at"] == before["ticket"]["updated_at"]


def test_a_member_who_only_sent_the_ticket_gets_the_same_as_a_resident(log_in):
    secretary = log_in("secretary")
    secretary.post("/ticket", json={"text": "Noise"})
    reply(log_in("treasurer"))
    set_status(log_in("treasurer"), "acting")
    send_to(log_in("treasurer"), "chair_person")

    seen = secretary.get("/tickets/1").json()

    assert seen["ticket"]["view"] == "sender"
    assert [message["by"] for message in seen["messages"]] == ["committee"]
    assert [(h["new"], h["by"]) for h in seen["history"]] == [("acting", "committee")]


def test_an_admin_with_the_resident_role_signs_as_admin(log_in, ben):
    admin = log_in("admin")
    assert reply(admin).status_code == 200
    assert set_status(admin, "acting").status_code == 200

    [message] = log_in("treasurer").get("/tickets/1").json()["messages"]

    assert message["author"] == {
        "email": "admin@example.com",
        "role": "resident",
        "as_admin": True,
    }
    assert ben.get("/tickets/1").json()["messages"][0]["by"] == "committee"


def test_an_admin_with_the_resident_role_replies_on_their_own_ticket_as_a_resident(log_in):
    admin = log_in("admin")
    admin.post("/ticket", json={"text": "Noise"})
    assert reply(admin).status_code == 200
    assert set_status(admin, "acting").status_code == 200
    assert send_to(admin, "secretary").status_code == 200

    seen = admin.get("/tickets/1").json()

    assert [message["author"]["as_admin"] for message in seen["messages"]] == [False]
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

    assert [(m["text"], m["by"]) for m in seen_by_ben] == [
        ("Which gate?", "committee"),
        ("The north one.", "you"),
    ]
    assert [(m["author"]["email"], m["mine"]) for m in seen_by_treasurer] == [
        ("treasurer@example.com", True),
        ("ben@example.com", False),
    ]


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
