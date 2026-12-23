import logging
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response

from app.adapters.api.schemas import LoginRequest, UserResponse
from app.adapters.auth.sessions import SESSION_LENGTH, Sessions
from app.domain.user import User

logger = logging.getLogger(__name__)

COOKIE = "ra_session"


def current_user(request: Request, ra_session: Annotated[str | None, Cookie()] = None) -> User:
    """Route guard. An endpoint with a CurrentUser argument answers 401 without a valid login."""
    sessions: Sessions = request.app.state.sessions
    user = sessions.user_of(ra_session) if ra_session else None
    if user is None:
        raise HTTPException(status_code=401, detail="Please log in.")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def auth_router(sessions: Sessions, cookie_secure: bool) -> APIRouter:
    router = APIRouter()

    @router.post("/login", response_model=UserResponse)
    def log_in(body: LoginRequest, response: Response) -> UserResponse:
        name = body.name.strip().lower()
        login = sessions.log_in(name, body.password)
        if login is None:
            # The name is not logged: people sometimes type their password there.
            logger.warning("Failed login")
            raise HTTPException(status_code=401, detail="Wrong name or password.")
        user, token = login
        response.set_cookie(
            COOKIE,
            token,
            max_age=int(SESSION_LENGTH.total_seconds()),
            httponly=True,  # JavaScript cannot read it
            secure=cookie_secure,  # sent over HTTPS only
            samesite="strict",  # not sent with requests that other websites start
        )
        logger.info("Login: user=%s", name)
        return UserResponse(name=user.name, role=user.role)

    @router.post("/logout", status_code=204)
    def log_out(response: Response) -> None:
        response.delete_cookie(COOKIE, httponly=True, secure=cookie_secure, samesite="strict")

    @router.get("/me", response_model=UserResponse)
    def me(user: CurrentUser) -> UserResponse:
        return UserResponse(name=user.name, role=user.role)

    return router
