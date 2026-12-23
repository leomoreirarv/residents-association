from dataclasses import dataclass
from enum import StrEnum


class Role(StrEnum):
    RESIDENT = "resident"
    COMMITTEE = "committee"


@dataclass(frozen=True)
class User:
    name: str
    role: Role
