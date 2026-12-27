"""Every cell of the table "who can do what": person x own or not x role of the ticket x action."""

from datetime import UTC, datetime
from itertools import product

import pytest

from app.domain.access import Action, can, handles, sign
from app.domain.ticket import (
    Author,
    Responsible,
    Ticket,
    TicketStatus,
)
from app.domain.user import Role, User

NOW = datetime(2026, 12, 27, 10, 0, tzinfo=UTC)

NOTHING = frozenset()
TALK = frozenset({Action.SEE, Action.REPLY})
ALL = frozenset({Action.SEE, Action.REPLY, Action.CHANGE_STATUS, Action.FORWARD})

# The three columns: a ticket sent to the chairperson, the treasurer, the secretary.
COLUMNS = (Responsible.CHAIR_PERSON, Responsible.TREASURER, Responsible.SECRETARY)
OWN, OTHER = True, False
RIGHTS = {
    (Role.RESIDENT, OTHER): (NOTHING, NOTHING, NOTHING),
    (Role.RESIDENT, OWN): (TALK, TALK, TALK),
    (Role.CHAIR_PERSON, OTHER): (ALL, NOTHING, NOTHING),
    (Role.CHAIR_PERSON, OWN): (ALL, TALK, TALK),
    (Role.TREASURER, OTHER): (NOTHING, ALL, NOTHING),
    (Role.TREASURER, OWN): (TALK, ALL, TALK),
    (Role.SECRETARY, OTHER): (NOTHING, NOTHING, ALL),
    (Role.SECRETARY, OWN): (TALK, TALK, ALL),
}
CELLS = [
    (role, own, responsible, action, action in rights)
    for (role, own), row in RIGHTS.items()
    for responsible, rights in zip(COLUMNS, row, strict=True)
    for action in Action
]


def ticket(own: bool, responsible: Responsible | None) -> Ticket:
    sender = "me@example.com" if own else "ben@example.com"
    return Ticket(1, sender, "Water!", responsible, None, TicketStatus.NEW, NOW, NOW)


def test_the_table_has_every_role():
    assert {role for role, _own in RIGHTS} == set(Role)
    assert set(COLUMNS) == set(Responsible)


@pytest.mark.parametrize(("role", "own", "responsible", "action", "allowed"), CELLS)
def test_rights_of_a_role(role, own, responsible, action, allowed):
    assert can(User("me@example.com", role), action, ticket(own, responsible)) is allowed


@pytest.mark.parametrize(
    ("role", "own", "responsible", "action"), list(product(Role, (OWN, OTHER), Responsible, Action))
)
def test_an_admin_can_do_everything_with_any_role(role, own, responsible, action):
    assert can(User("me@example.com", role, is_admin=True), action, ticket(own, responsible))


@pytest.mark.parametrize(("role", "action"), list(product(Role, Action)))
def test_only_an_admin_and_the_sender_reach_a_ticket_without_a_role(role, action):
    user = User("me@example.com", role)

    assert not can(user, action, ticket(OTHER, None))
    assert can(user, action, ticket(OWN, None)) is (action in TALK)
    assert can(User("me@example.com", role, is_admin=True), action, ticket(OTHER, None))


def test_the_sender_of_a_ticket_does_not_handle_it():
    assert not handles(User("me@example.com", Role.RESIDENT), ticket(OWN, Responsible.TREASURER))


@pytest.mark.parametrize(
    ("role", "is_admin", "own", "action", "as_admin"),
    [
        (Role.RESIDENT, True, OTHER, Action.REPLY, True),
        (Role.RESIDENT, True, OTHER, Action.CHANGE_STATUS, True),
        (Role.RESIDENT, True, OTHER, Action.FORWARD, True),
        # Their own ticket: they write as a resident, but only an admin can do the rest.
        (Role.RESIDENT, True, OWN, Action.REPLY, False),
        (Role.RESIDENT, True, OWN, Action.CHANGE_STATUS, True),
        (Role.RESIDENT, True, OWN, Action.FORWARD, True),
        (Role.RESIDENT, False, OWN, Action.REPLY, False),
        # A committee role says enough.
        (Role.SECRETARY, True, OTHER, Action.REPLY, False),
        (Role.SECRETARY, False, OTHER, Action.REPLY, False),
    ],
)
def test_who_signs_as_admin(role, is_admin, own, action, as_admin):
    user = User("me@example.com", role, is_admin)

    author = sign(user, action, ticket(own, Responsible.SECRETARY))

    assert author == Author("me@example.com", role, as_admin)
