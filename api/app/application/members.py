from app.application.ports import MemberStore
from app.domain.errors import AlreadyMember, MemberNotFound, NotAllowed
from app.domain.user import Role, User, clean_email


class Members:
    """Use cases for the admin area: who can log in, and with which role.

    Nobody can become an admin here. That needs the command line (see app/accounts.py), so
    somebody who gets into an admin's session cannot make more admins or lock the admins out.
    """

    def __init__(self, store: MemberStore) -> None:
        self._store = store

    def all(self, user: User) -> list[User]:
        self._check(user)
        return self._store.all()

    # Adding and changing are separate. Two admins can work at the same time, with an old list
    # on the page. So adding never changes a role, and a new role never adds a removed person.
    def add(self, email: str, role: Role, user: User) -> None:
        self._check(user)
        if not self._store.add(clean_email(email), role):
            raise AlreadyMember("This address is already on the list.")

    def set_role(self, email: str, role: Role, user: User) -> None:
        self._check(user)
        if not self._store.set_role(clean_email(email), role):
            raise MemberNotFound("This address is not on the list.")

    def remove(self, email: str, user: User) -> None:
        """An address that is not on the list is fine: the result is the same."""
        self._check(user)
        # Not clean_email: it must be possible to remove an address that it refuses today.
        cleaned = email.strip().lower()
        if any(member.is_admin for member in self._store.all() if member.email == cleaned):
            raise NotAllowed("An admin can only be removed on the command line.")
        self._store.remove(cleaned)

    @staticmethod
    def _check(user: User) -> None:
        if not user.is_admin:
            raise NotAllowed("Only an admin can manage the members.")
