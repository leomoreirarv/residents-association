import logging
import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse

from app.adapters.api.auth import CurrentUser, auth_router
from app.adapters.api.schemas import TicketRequest, TicketResponse
from app.adapters.auth.sessions import Sessions
from app.application.classify_ticket import ClassifyTicket
from app.domain.errors import ClassificationFailed, DailyLimitReached, InvalidTicketText

logger = logging.getLogger(__name__)


def create_app(
    use_case: ClassifyTicket,
    sessions: Sessions,
    google_client_id: str,
    cookie_secure: bool = True,
) -> FastAPI:
    app = FastAPI(title="RA Ticket Classifier")
    app.state.sessions = sessions
    app.include_router(auth_router(sessions, google_client_id, cookie_secure))

    @app.middleware("http")
    async def log_requests(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        started = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            logger.exception("%s %s crashed", request.method, request.url.path)
            raise
        elapsed_ms = round((time.perf_counter() - started) * 1000)
        logger.info(
            "%s %s -> %d in %d ms",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
        )
        return response

    @app.post("/ticket", response_model=TicketResponse)
    def post_ticket(body: TicketRequest, user: CurrentUser) -> TicketResponse:
        result = use_case.execute(body.text, user=user.email)
        return TicketResponse(
            ticket_priority=result.priority,
            ticket_summary=result.summary,
            ticket_responsible=result.responsible,
            ticket_sentiment=result.sentiment,
            ticket_card_type=result.card_type,
            ticket_reply=result.reply,
        )

    @app.exception_handler(InvalidTicketText)
    async def handle_invalid_text(_request: Request, error: InvalidTicketText) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": str(error)})

    @app.exception_handler(ClassificationFailed)
    async def handle_classification_failed(
        _request: Request, _error: ClassificationFailed
    ) -> JSONResponse:
        # The cause is logged by the adapter. Do not leak details to the caller.
        return JSONResponse(
            status_code=502, content={"detail": "The ticket could not be classified."}
        )

    @app.exception_handler(DailyLimitReached)
    async def handle_daily_limit(_request: Request, error: DailyLimitReached) -> JSONResponse:
        # nginx also answers 429 (too many per minute). The code tells the SPA which one it is.
        return JSONResponse(status_code=429, content={"detail": str(error), "code": "daily_limit"})

    return app
