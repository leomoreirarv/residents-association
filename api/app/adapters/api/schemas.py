from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.domain.ticket import CardType, Priority, Responsible, Sentiment, TicketStatus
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
    created_at: datetime
    updated_at: datetime
    classification: TicketResponse


class MessageResponse(BaseModel):
    # None when a resident reads a message from the committee.
    author: str | None
    author_role: Role
    mine: bool
    text: str
    created_at: datetime


class TicketDetailResponse(BaseModel):
    ticket: SavedTicketResponse
    messages: list[MessageResponse]


class StatusRequest(BaseModel):
    status: TicketStatus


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
