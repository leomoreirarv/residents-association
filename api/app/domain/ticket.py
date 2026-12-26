from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum

from app.domain.errors import InvalidClassification
from app.domain.user import Role, User

TICKET_MAX_LENGTH = 2000
SUMMARY_MAX_LENGTH = 300
REPLY_MAX_LENGTH = 500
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


@dataclass(frozen=True)
class TicketClassification:
    priority: Priority
    summary: str
    responsible: Responsible
    sentiment: Sentiment
    card_type: CardType
    reply: str

    def __post_init__(self) -> None:
        self._check_text("Summary", self.summary, SUMMARY_MAX_LENGTH)
        self._check_text("Reply", self.reply, REPLY_MAX_LENGTH)

    @staticmethod
    def _check_text(name: str, value: str, max_length: int) -> None:
        if not value.strip():
            raise InvalidClassification(f"{name} must not be blank.")
        if len(value) > max_length:
            raise InvalidClassification(f"{name} must have at most {max_length} characters.")


@dataclass(frozen=True)
class Message:
    """A reply that a person wrote. The reply of the model is in the classification."""

    author: str
    # The role at the time of writing, so that old messages keep the right name.
    author_role: Role
    text: str
    created_at: datetime


@dataclass(frozen=True)
class Ticket:
    id: int
    created_by: str
    text: str
    classification: TicketClassification
    status: TicketStatus
    created_at: datetime
    updated_at: datetime

    def is_visible_to(self, user: User) -> bool:
        return user.role.is_committee or self.created_by == user.email
