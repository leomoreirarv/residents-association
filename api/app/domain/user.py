import re
from dataclasses import dataclass
from enum import StrEnum

from app.domain.errors import InvalidEmail

# The longest address that email systems accept.
EMAIL_MAX_LENGTH = 254


class Role(StrEnum):
    RESIDENT = "resident"
    CHAIR_PERSON = "chair_person"
    TREASURER = "treasurer"
    SECRETARY = "secretary"

    @property
    def is_committee(self) -> bool:
        """Every committee role has the same rights. To change that, split this property."""
        return self in COMMITTEE_ROLES


# Listed one by one, so that a new role starts without committee access.
COMMITTEE_ROLES = frozenset({Role.CHAIR_PERSON, Role.TREASURER, Role.SECRETARY})


@dataclass(frozen=True)
class User:
    email: str
    role: Role
    # Can manage the accounts. Separate from the role: it gives no access to tickets.
    is_admin: bool = False


def clean_email(value: str) -> str:
    """Only catches typing mistakes. Google checks that the address is real."""
    email = value.strip().lower()
    if len(email) > EMAIL_MAX_LENGTH or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise InvalidEmail("This is not an email address.")
    return email
