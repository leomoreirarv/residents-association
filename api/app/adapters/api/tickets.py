from typing import Annotated

from fastapi import APIRouter, Path, Response

from app.adapters.api.auth import CurrentUser
from app.adapters.api.schemas import (
    AuthorResponse,
    ChangeResponse,
    MessageRequest,
    MessageResponse,
    ResponsibleRequest,
    SavedTicketResponse,
    StatusRequest,
    TicketDetailResponse,
    TicketRequest,
    TicketResponse,
)
from app.application.tickets import Tickets
from app.domain.access import Action, can, handles
from app.domain.errors import TicketNotFound
from app.domain.ticket import Change, Message, Ticket, TicketClassification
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
        can_change_status=can(user, Action.CHANGE_STATUS, ticket),
        can_forward=can(user, Action.FORWARD, ticket),
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
        classification=classification_response(ticket.classification),
    )


def message_response(message: Message, user: User, handler: bool) -> MessageResponse:
    author = message.author
    mine = author.email == user.email
    return MessageResponse(
        # The sender of the ticket sees "Secretary", not the private address of that person.
        author=author.email if mine or handler else None,
        author_role=author.role,
        as_admin=author.as_admin,
        mine=mine,
        text=message.text,
        created_at=message.created_at,
    )


def change_response(change: Change, handler: bool) -> ChangeResponse:
    author = change.author
    return ChangeResponse(
        kind=change.kind,
        old=change.old,
        new=change.new,
        author=AuthorResponse(email=author.email, role=author.role, as_admin=author.as_admin)
        if handler
        else None,
        created_at=change.created_at,
    )


def tickets_router(tickets: Tickets) -> APIRouter:
    router = APIRouter()

    def detail(ticket_id: int, user: User) -> TicketDetailResponse:
        ticket, messages, history = tickets.open(ticket_id, user)
        handler = handles(user, ticket)
        return TicketDetailResponse(
            ticket=saved_ticket(ticket, user),
            messages=[message_response(message, user, handler) for message in messages],
            history=[change_response(change, handler) for change in history],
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

    @router.put(
        "/tickets/{ticket_id}/responsible",
        response_model=TicketDetailResponse,
        responses={204: {"description": "Sent. You cannot see this ticket any more."}},
    )
    def put_responsible(
        ticket_id: TicketId, body: ResponsibleRequest, user: CurrentUser
    ) -> TicketDetailResponse | Response:
        tickets.forward(ticket_id, body.responsible, user)
        try:
            return detail(ticket_id, user)
        except TicketNotFound:
            return Response(status_code=204)

    @router.post("/tickets/{ticket_id}/messages", response_model=TicketDetailResponse)
    def post_message(
        ticket_id: TicketId, body: MessageRequest, user: CurrentUser
    ) -> TicketDetailResponse:
        tickets.reply(ticket_id, body.text, user)
        return detail(ticket_id, user)

    return router
