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


@dataclass(frozen=True)
class User:
    email: str
    role: Role
    # Can manage the accounts and handle every ticket (see access.py). Separate from the role.
    is_admin: bool = False


def clean_email(value: str) -> str:
    """Only catches typing mistakes. Google checks that the address is real."""
    email = value.strip().lower()
    looks_right = re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)
    # Text from a chat can bring invisible characters along. Such an address can never log in.
    if len(email) > EMAIL_MAX_LENGTH or not looks_right or not email.isprintable():
        raise InvalidEmail("This is not an email address.")
    return email
