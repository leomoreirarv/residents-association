from dataclasses import dataclass
from enum import StrEnum


class Role(StrEnum):
    RESIDENT = "resident"
    CHAIR_PERSON = "chair_person"
    TREASURER = "treasurer"
    SECRETARY = "secretary"
    # A committee member without a named post.
    COMMITTEE = "committee"

    @property
    def is_committee(self) -> bool:
        """Every committee role has the same rights. To change that, split this property."""
        return self in COMMITTEE_ROLES


# Listed one by one, so that a new role starts without committee access.
COMMITTEE_ROLES = frozenset({Role.CHAIR_PERSON, Role.TREASURER, Role.SECRETARY, Role.COMMITTEE})


@dataclass(frozen=True)
class User:
    email: str
    role: Role
