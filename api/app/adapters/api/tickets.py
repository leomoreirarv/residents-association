from typing import Annotated

from fastapi import APIRouter, Path

from app.adapters.api.auth import CurrentUser
from app.adapters.api.schemas import (
    MessageRequest,
    MessageResponse,
    SavedTicketResponse,
    StatusRequest,
    TicketDetailResponse,
    TicketRequest,
    TicketResponse,
)
from app.application.tickets import Tickets
from app.domain.ticket import Message, Ticket, TicketClassification
from app.domain.user import User

# The upper limit is the biggest number SQLite can store.
TicketId = Annotated[int, Path(ge=1, le=2**63 - 1)]


def classification_response(result: TicketClassification) -> TicketResponse:
    return TicketResponse(
        ticket_priority=result.priority,
        ticket_summary=result.summary,
        ticket_responsible=result.responsible,
        ticket_sentiment=result.sentiment,
        ticket_card_type=result.card_type,
        ticket_reply=result.reply,
    )


def saved_ticket(ticket: Ticket, user: User) -> SavedTicketResponse:
    return SavedTicketResponse(
        id=ticket.id,
        status=ticket.status,
        text=ticket.text,
        created_by=ticket.created_by,
        mine=ticket.created_by == user.email,
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
        classification=classification_response(ticket.classification),
    )


def message_response(message: Message, user: User) -> MessageResponse:
    mine = message.author == user.email
    # A resident sees "Secretary", not the private address of that person.
    show_author = mine or user.role.is_committee
    return MessageResponse(
        author=message.author if show_author else None,
        author_role=message.author_role,
        mine=mine,
        text=message.text,
        created_at=message.created_at,
    )


def tickets_router(tickets: Tickets) -> APIRouter:
    router = APIRouter()

    def detail(ticket_id: int, user: User) -> TicketDetailResponse:
        ticket, messages = tickets.open(ticket_id, user)
        return TicketDetailResponse(
            ticket=saved_ticket(ticket, user),
            messages=[message_response(message, user) for message in messages],
        )

    @router.post("/ticket", response_model=TicketResponse)
    def post_ticket(body: TicketRequest, user: CurrentUser) -> TicketResponse:
        return classification_response(tickets.submit(body.text, user).classification)

    @router.get("/tickets", response_model=list[SavedTicketResponse])
    def list_tickets(user: CurrentUser) -> list[SavedTicketResponse]:
        return [saved_ticket(ticket, user) for ticket in tickets.visible_to(user)]

    @router.get("/tickets/{ticket_id}", response_model=TicketDetailResponse)
    def get_ticket(ticket_id: TicketId, user: CurrentUser) -> TicketDetailResponse:
        return detail(ticket_id, user)

    @router.put("/tickets/{ticket_id}/status", response_model=TicketDetailResponse)
    def put_status(
        ticket_id: TicketId, body: StatusRequest, user: CurrentUser
    ) -> TicketDetailResponse:
        tickets.set_status(ticket_id, body.status, user)
        return detail(ticket_id, user)

    @router.post("/tickets/{ticket_id}/messages", response_model=TicketDetailResponse)
    def post_message(
        ticket_id: TicketId, body: MessageRequest, user: CurrentUser
    ) -> TicketDetailResponse:
        tickets.reply(ticket_id, body.text, user)
        return detail(ticket_id, user)

    return router
