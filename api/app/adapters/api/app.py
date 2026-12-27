import logging
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from threading import Thread

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse

from app.adapters.api.auth import auth_router
from app.adapters.api.members import members_router
from app.adapters.api.tickets import tickets_router
from app.adapters.auth.sessions import Sessions
from app.application.members import Members
from app.application.sort_tickets import SortTickets
from app.application.tickets import Tickets
from app.domain.errors import (
    AlreadyMember,
    InvalidEmail,
    InvalidMessage,
    InvalidStatus,
    InvalidTicketText,
    MemberNotFound,
    NotAllowed,
    TicketNotFound,
    TooManyTickets,
)
from app.logging_config import places

logger = logging.getLogger(__name__)


def create_app(
    tickets: Tickets,
    sorting: SortTickets,
    members: Members,
    sessions: Sessions,
    google_client_id: str,
    cookie_secure: bool = True,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        # Tickets that were not sorted because the app stopped. The list is made before the
        # first request, so it has no new ticket in it, and no ticket is sorted twice.
        waiting = sorting.waiting()
        logger.info("Tickets that still wait for sorting: %d", len(waiting))
        # daemon: the app can stop at any time. The rest then waits for the next start.
        Thread(target=sorting.sort_all, args=(waiting,), daemon=True).start()
        yield

    app = FastAPI(title="Residents Association", lifespan=lifespan)
    app.state.sessions = sessions
    app.include_router(auth_router(sessions, google_client_id, cookie_secure))
    app.include_router(tickets_router(tickets, sorting))
    app.include_router(members_router(members))

    @app.middleware("http")
    async def log_requests(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception as error:
            # Not raised again: the server would log the message of the error, and that can
            # hold what somebody wrote.
            logger.error(
                "%s %s crashed: %s at %s",
                request.method,
                request.url.path,
                type(error).__name__,
                places(error),
            )
            response = JSONResponse(status_code=500, content={"detail": "Something went wrong."})
        elapsed_ms = round((time.perf_counter() - started) * 1000)
        logger.info(
            "%s %s -> %d in %d ms",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )
        return response

    @app.exception_handler(InvalidTicketText)
    @app.exception_handler(InvalidEmail)
    @app.exception_handler(InvalidMessage)
    @app.exception_handler(InvalidStatus)
    async def handle_invalid_input(_request: Request, error: Exception) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": str(error)})

    @app.exception_handler(AlreadyMember)
    async def handle_conflict(_request: Request, error: AlreadyMember) -> JSONResponse:
        return JSONResponse(status_code=409, content={"detail": str(error)})

    @app.exception_handler(TicketNotFound)
    @app.exception_handler(MemberNotFound)
    async def handle_not_found(_request: Request, error: Exception) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": str(error)})

    @app.exception_handler(NotAllowed)
    async def handle_not_allowed(_request: Request, error: NotAllowed) -> JSONResponse:
        return JSONResponse(status_code=403, content={"detail": str(error)})

    @app.exception_handler(TooManyTickets)
    async def handle_too_many(_request: Request, error: TooManyTickets) -> JSONResponse:
        # nginx also answers 429 (too many per minute). The code tells the SPA which one it is.
        return JSONResponse(status_code=429, content={"detail": str(error), "code": "daily_limit"})

    return app
