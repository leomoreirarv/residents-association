from pydantic import BaseModel, Field, field_validator

from app.domain.ticket import CardType, Priority, Responsible, Sentiment
from app.domain.user import Role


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


class LoginRequest(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=200)


class UserResponse(BaseModel):
    name: str
    role: Role
