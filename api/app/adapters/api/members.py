import logging

from fastapi import APIRouter

from app.adapters.api.auth import CurrentUser
from app.adapters.api.schemas import MemberRequest, RemoveMemberRequest, UserResponse
from app.application.members import Members
from app.domain.user import User

logger = logging.getLogger(__name__)


def members_router(members: Members) -> APIRouter:
    """Every call answers with the new list.

    The address is always in the body, never in the URL, because URLs end up in the logs.
    """
    router = APIRouter()

    def response(user: User) -> list[UserResponse]:
        return [UserResponse.of(member) for member in members.all(user)]

    @router.get("/members", response_model=list[UserResponse])
    def list_members(user: CurrentUser) -> list[UserResponse]:
        return response(user)

    @router.post("/members", response_model=list[UserResponse])
    def add_member(body: MemberRequest, user: CurrentUser) -> list[UserResponse]:
        members.add(body.email, body.role, user)
        logger.info("Member added: role=%s", body.role)
        return response(user)

    @router.put("/members", response_model=list[UserResponse])
    def change_role(body: MemberRequest, user: CurrentUser) -> list[UserResponse]:
        members.set_role(body.email, body.role, user)
        logger.info("Role changed: role=%s", body.role)
        return response(user)

    @router.post("/members/remove", response_model=list[UserResponse])
    def remove_member(body: RemoveMemberRequest, user: CurrentUser) -> list[UserResponse]:
        members.remove(body.email, user)
        logger.info("Member removed")
        return response(user)

    return router
