from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from app.domain.errors import InvalidClassification, InvalidTicketText
from app.domain.user import Role

TICKET_MAX_LENGTH = 2000
SUMMARY_MAX_LENGTH = 300
MESSAGE_MAX_LENGTH = 2000


class Priority(StrEnum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class Responsible(StrEnum):
    CHAIR_PERSON = "chair_person"
    TREASURER = "treasurer"
    SECRETARY = "secretary"


class Sentiment(StrEnum):
    """Tone of the resident: LOW is negative, NORMAL is neutral, HIGH is positive."""

    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"


class CardType(StrEnum):
    """Which card the UI shows. The model picks one value from this fixed menu."""

    URGENT = "urgent"
    QUESTION = "question"
    COMPLAINT = "complaint"
    GENERAL = "general"


class TicketStatus(StrEnum):
    """NEW is set by the app when a ticket arrives. The committee picks the others."""

    NEW = "new"
    UNDER_REVIEW = "under_review"
    ACTING = "acting"
    POSTPONED = "postponed"
    REJECTED = "rejected"
    CLOSED = "closed"


def clean_ticket_text(value: str) -> str:
    text = value.strip()
    if not text:
        raise InvalidTicketText("Ticket text must not be blank.")
    if len(text) > TICKET_MAX_LENGTH:
        raise InvalidTicketText(f"Ticket text must have at most {TICKET_MAX_LENGTH} characters.")
    return text


@dataclass(frozen=True)
class TicketClassification:
    """What the model says about a ticket. Only for the people who handle it."""

    priority: Priority
    summary: str
    sentiment: Sentiment
    card_type: CardType

    def __post_init__(self) -> None:
        if not self.summary.strip():
            raise InvalidClassification("Summary must not be blank.")
        if len(self.summary) > SUMMARY_MAX_LENGTH:
            raise InvalidClassification(
                f"Summary must have at most {SUMMARY_MAX_LENGTH} characters."
            )


@dataclass(frozen=True)
class Author:
    """Who wrote a message or made a change."""

    email: str
    # The role at that time, so that old entries keep the right name.
    role: Role
    # True: the person used the admin permission, so the page shows "Admin", not the role.
    as_admin: bool = False


@dataclass(frozen=True)
class Message:
    """A reply that a person wrote."""

    author: Author
    text: str
    created_at: datetime


class ChangeKind(StrEnum):
    STATUS = "status"
    RESPONSIBLE = "responsible"


# The old value in the history when an admin gives a role to a ticket that had none.
NOT_SORTED = "not_sorted"


@dataclass(frozen=True)
class Change:
    """One entry in the history of a ticket: a new status, or sent to another role."""

    author: Author
    kind: ChangeKind
    old: str
    new: str
    created_at: datetime


@dataclass(frozen=True)
class Ticket:
    id: int
    created_by: str
    text: str
    # None: nobody handles it yet, except an admin. The model or an admin picks the role.
    responsible: Responsible | None
    # None: the model has not sorted it, or could not.
    classification: TicketClassification | None
    status: TicketStatus
    created_at: datetime
    # The last new status or reply. Not a forward, because the sender must not notice it.
    updated_at: datetime
