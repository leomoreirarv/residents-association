from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Path, Response

from app.adapters.api.auth import CurrentUser
from app.adapters.api.schemas import (
    AuthorResponse,
    ChangeRequest,
    ClassificationResponse,
    HandlerChangeResponse,
    HandlerDetailResponse,
    HandlerMessageResponse,
    HandlerTicketResponse,
    MessageRequest,
    ReceiptResponse,
    ResponsibleRequest,
    SenderChangeResponse,
    SenderDetailResponse,
    SenderMessageResponse,
    SenderTicketResponse,
    StatusRequest,
    TicketRequest,
)
from app.application.sort_tickets import SortTickets
from app.application.tickets import OpenTicket, Tickets
from app.domain.access import Action, can, handles
from app.domain.errors import TicketNotFound
from app.domain.ticket import Author, Ticket, TicketClassification
from app.domain.user import User

# The upper limit is the biggest number SQLite can store.
TicketId = Annotated[int, Path(ge=1, le=2**63 - 1)]
TicketAnswer = HandlerTicketResponse | SenderTicketResponse
DetailAnswer = HandlerDetailResponse | SenderDetailResponse


def receipt(ticket: Ticket) -> ReceiptResponse:
    message = f"We received your ticket #{ticket.id} and the committee will review it."
    return ReceiptResponse(id=ticket.id, message=f"Thank you. {message}")


def sender_ticket(ticket: Ticket) -> SenderTicketResponse:
    return SenderTicketResponse(
        id=ticket.id,
        status=ticket.status,
        text=ticket.text,
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
    )


def sender_detail(opened: OpenTicket, user: User) -> SenderDetailResponse:
    def by(author: Author) -> Literal["you", "committee"]:
        return "you" if author.email == user.email else "committee"

    return SenderDetailResponse(
        ticket=sender_ticket(opened.ticket),
        messages=[
            SenderMessageResponse(
                by=by(message.author), text=message.text, created_at=message.created_at
            )
            for message in opened.messages
        ],
        history=[
            SenderChangeResponse(by=by(change.author), new=change.new, created_at=change.created_at)
            for change in opened.history
        ],
    )


def classification_response(result: TicketClassification) -> ClassificationResponse:
    return ClassificationResponse(
        priority=result.priority,
        summary=result.summary,
        sentiment=result.sentiment,
        card_type=result.card_type,
    )


def author_response(author: Author) -> AuthorResponse:
    return AuthorResponse(email=author.email, role=author.role, as_admin=author.as_admin)


def handler_ticket(ticket: Ticket, user: User) -> HandlerTicketResponse:
    result = ticket.classification
    return HandlerTicketResponse(
        id=ticket.id,
        status=ticket.status,
        text=ticket.text,
        created_by=ticket.created_by,
        mine=ticket.created_by == user.email,
        can_change_status=can(user, Action.CHANGE_STATUS, ticket),
        can_forward=can(user, Action.FORWARD, ticket),
        created_at=ticket.created_at,
        updated_at=ticket.updated_at,
        responsible=ticket.responsible,
        classification=classification_response(result) if result else None,
    )


def handler_detail(opened: OpenTicket, user: User) -> HandlerDetailResponse:
    return HandlerDetailResponse(
        ticket=handler_ticket(opened.ticket, user),
        messages=[
            HandlerMessageResponse(
                author=author_response(message.author),
                mine=message.author.email == user.email,
                text=message.text,
                created_at=message.created_at,
            )
            for message in opened.messages
        ],
        history=[
            HandlerChangeResponse(
                author=author_response(change.author),
                mine=change.author.email == user.email,
                kind=change.kind,
                old=change.old,
                new=change.new,
                created_at=change.created_at,
            )
            for change in opened.history
        ],
    )


def tickets_router(tickets: Tickets, sorting: SortTickets) -> APIRouter:
    router = APIRouter()

    def ticket_answer(ticket: Ticket, user: User) -> TicketAnswer:
        return handler_ticket(ticket, user) if handles(user, ticket) else sender_ticket(ticket)

    def detail(ticket_id: int, user: User) -> DetailAnswer:
        opened = tickets.open(ticket_id, user)
        if handles(user, opened.ticket):
            return handler_detail(opened, user)
        return sender_detail(opened, user)

    @router.post("/ticket", response_model=ReceiptResponse)
    def post_ticket(
        body: TicketRequest, user: CurrentUser, background: BackgroundTasks
    ) -> ReceiptResponse:
        ticket = tickets.submit(body.text, user)
        # Runs after the answer. If the app stops before the end, the next start does it.
        background.add_task(sorting.sort_all, [ticket.id])
        return receipt(ticket)

    @router.get("/tickets", response_model=list[TicketAnswer])
    def list_tickets(user: CurrentUser) -> list[TicketAnswer]:
        return [ticket_answer(ticket, user) for ticket in tickets.visible_to(user)]

    @router.get("/tickets/{ticket_id}", response_model=DetailAnswer)
    def get_ticket(ticket_id: TicketId, user: CurrentUser) -> DetailAnswer:
        return detail(ticket_id, user)

    def detail_if_visible(ticket_id: int, user: User) -> DetailAnswer | Response:
        try:
            return detail(ticket_id, user)
        except TicketNotFound:
            return Response(status_code=204)

    @router.patch(
        "/tickets/{ticket_id}",
        response_model=DetailAnswer,
        responses={204: {"description": "Saved. You cannot see this ticket any more."}},
    )
    def patch_ticket(
        ticket_id: TicketId, body: ChangeRequest, user: CurrentUser
    ) -> DetailAnswer | Response:
        tickets.change(ticket_id, user, body.status, body.responsible)
        return detail_if_visible(ticket_id, user)

    # The next two are for the page from before the dashboard. Remove them once no browser
    # uses it any more.
    @router.put("/tickets/{ticket_id}/status", response_model=DetailAnswer)
    def put_status(ticket_id: TicketId, body: StatusRequest, user: CurrentUser) -> DetailAnswer:
        tickets.change(ticket_id, user, status=body.status)
        return detail(ticket_id, user)

    @router.put("/tickets/{ticket_id}/responsible", response_model=DetailAnswer)
    def put_responsible(
        ticket_id: TicketId, body: ResponsibleRequest, user: CurrentUser
    ) -> DetailAnswer | Response:
        tickets.change(ticket_id, user, responsible=body.responsible)
        return detail_if_visible(ticket_id, user)

    @router.post("/tickets/{ticket_id}/messages", response_model=DetailAnswer)
    def post_message(ticket_id: TicketId, body: MessageRequest, user: CurrentUser) -> DetailAnswer:
        tickets.reply(ticket_id, body.text, user)
        return detail(ticket_id, user)

    return router
