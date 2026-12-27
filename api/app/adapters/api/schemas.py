from datetime import datetime

from pydantic import BaseModel, Field, field_validator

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


class TicketResponse(BaseModel):
    ticket_priority: Priority
    ticket_summary: str
    ticket_responsible: Responsible
    ticket_sentiment: Sentiment
    ticket_card_type: CardType
    ticket_reply: str


class SavedTicketResponse(BaseModel):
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
    classification: TicketResponse


class MessageResponse(BaseModel):
    # None when the sender of the ticket reads a message from the committee.
    author: str | None
    author_role: Role
    # True: show "Admin", not the role.
    as_admin: bool
    mine: bool
    text: str
    created_at: datetime


class AuthorResponse(BaseModel):
    email: str
    role: Role
    as_admin: bool


class ChangeResponse(BaseModel):
    kind: ChangeKind
    old: str
    new: str
    # None when the reader does not handle the ticket.
    author: AuthorResponse | None
    created_at: datetime


class TicketDetailResponse(BaseModel):
    ticket: SavedTicketResponse
    messages: list[MessageResponse]
    history: list[ChangeResponse]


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
