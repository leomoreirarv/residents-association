import logging
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response

from app.adapters.api.schemas import ConfigResponse, LoginRequest, UserResponse
from app.adapters.auth.google import GoogleUnavailable
from app.adapters.auth.sessions import SESSION_LENGTH, NotApproved, Sessions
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


def auth_router(sessions: Sessions, google_client_id: str, cookie_secure: bool) -> APIRouter:
    router = APIRouter()

    @router.get("/config", response_model=ConfigResponse)
    def config() -> ConfigResponse:
        # The client ID is public. The page needs it to show Google's button.
        return ConfigResponse(google_client_id=google_client_id)

    @router.post("/login", response_model=UserResponse)
    def log_in(body: LoginRequest, response: Response) -> UserResponse:
        try:
            login = sessions.log_in(body.credential)
        except NotApproved:
            logger.warning("Login refused: the address is not approved")
            raise HTTPException(status_code=403, detail="This account is not approved.") from None
        except GoogleUnavailable as error:
            logger.exception("Login failed: cannot load Google's keys")
            raise HTTPException(status_code=503, detail="Cannot reach Google.") from error
        if login is None:
            logger.warning("Login refused: the Google token is not valid")
            raise HTTPException(status_code=401, detail="The Google login is not valid.")
        user, token = login
        response.set_cookie(
            COOKIE,
            token,
            max_age=int(SESSION_LENGTH.total_seconds()),
            httponly=True,  # JavaScript cannot read it
            secure=cookie_secure,  # sent over HTTPS only
            samesite="strict",  # not sent with requests that other websites start
        )
        logger.info("Login: role=%s", user.role)
        return UserResponse(email=user.email, role=user.role)

    @router.post("/logout", status_code=204)
    def log_out(response: Response) -> None:
        response.delete_cookie(COOKIE, httponly=True, secure=cookie_secure, samesite="strict")

    @router.get("/me", response_model=UserResponse)
    def me(user: CurrentUser) -> UserResponse:
        return UserResponse(email=user.email, role=user.role)

    return router
