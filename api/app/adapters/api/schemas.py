from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.domain.ticket import (
    CardType,
    ChangeKind,
    Priority,
    Responsible,
    Sentiment,
    TicketStatus,
)
from app.domain.user import Role, User


class TicketRequest(BaseModel):
    text: str = Field(min_length=1)

    @field_validator("text")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("text must not be blank")
        return value


class ReceiptResponse(BaseModel):
    """The answer to a new ticket. The page shows the message as it is."""

    id: int
    message: str


# There are two kinds of answers about a ticket, one for each kind of reader. They share no
# base class, so a new field for the committee never reaches the sender by accident.


class SenderTicketResponse(BaseModel):
    """For the person who sent it: nothing from the model, and not who it was sent to."""

    view: Literal["sender"] = "sender"
    id: int
    status: TicketStatus
    text: str
    created_at: datetime
    updated_at: datetime


class SenderMessageResponse(BaseModel):
    # Never a role, a name or an address.
    by: Literal["you", "committee"]
    text: str
    created_at: datetime


class SenderChangeResponse(BaseModel):
    by: Literal["you", "committee"]
    new: TicketStatus
    created_at: datetime


class SenderDetailResponse(BaseModel):
    ticket: SenderTicketResponse
    messages: list[SenderMessageResponse]
    history: list[SenderChangeResponse]


class ClassificationResponse(BaseModel):
    priority: Priority
    summary: str
    sentiment: Sentiment
    card_type: CardType


class HandlerTicketResponse(BaseModel):
    """For the people who handle it: the role it was sent to, and the admins."""

    view: Literal["handler"] = "handler"
    id: int
    status: TicketStatus
    text: str
    created_by: str
    mine: bool
    # What the current user may do, so that the page never repeats the rules.
    can_change_status: bool
    can_forward: bool
    created_at: datetime
    updated_at: datetime
    # Both are None when the ticket is not sorted. An admin can pick the role first.
    responsible: Responsible | None
    classification: ClassificationResponse | None


class AuthorResponse(BaseModel):
    email: str
    role: Role
    # True: show "Admin", not the role.
    as_admin: bool


class HandlerMessageResponse(BaseModel):
    author: AuthorResponse
    mine: bool
    text: str
    created_at: datetime


class HandlerChangeResponse(BaseModel):
    author: AuthorResponse
    mine: bool
    kind: ChangeKind
    # A status or a role. The old role is "not_sorted" when the ticket had none.
    old: str
    new: str
    created_at: datetime


class HandlerDetailResponse(BaseModel):
    ticket: HandlerTicketResponse
    messages: list[HandlerMessageResponse]
    history: list[HandlerChangeResponse]


class ChangeRequest(BaseModel):
    """A value that is missing stays as it is."""

    # A wrong name is an error. Without this, nothing would change and nobody would notice.
    model_config = ConfigDict(extra="forbid")

    status: TicketStatus | None = None
    responsible: Responsible | None = None


class StatusRequest(BaseModel):
    status: TicketStatus


class ResponsibleRequest(BaseModel):
    responsible: Responsible


class MessageRequest(BaseModel):
    # The use case checks blank and too long texts.
    text: str


class LoginRequest(BaseModel):
    # The ID token from Google's button.
    credential: str = Field(min_length=1, max_length=8192)


class ConfigResponse(BaseModel):
    google_client_id: str


class UserResponse(BaseModel):
    email: str
    role: Role
    is_admin: bool

    @classmethod
    def of(cls, user: User) -> "UserResponse":
        return cls(email=user.email, role=user.role, is_admin=user.is_admin)


class MemberRequest(BaseModel):
    # The use case checks the address.
    email: str
    role: Role


class RemoveMemberRequest(BaseModel):
    email: str
