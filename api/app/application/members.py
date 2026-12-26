from app.application.ports import MemberStore
from app.domain.errors import NotAllowed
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

    def save(self, email: str, role: Role, user: User) -> None:
        """Approves the address, or changes the role of one that is on the list."""
        self._check(user)
        self._store.save(User(clean_email(email), role))

    def remove(self, email: str, user: User) -> None:
        """An address that is not on the list is fine: the result is the same."""
        self._check(user)
        cleaned = clean_email(email)
        if any(member.is_admin for member in self._store.all() if member.email == cleaned):
            raise NotAllowed("An admin can only be removed on the command line.")
        self._store.remove(cleaned)

    @staticmethod
    def _check(user: User) -> None:
        if not user.is_admin:
            raise NotAllowed("Only an admin can manage the members.")
