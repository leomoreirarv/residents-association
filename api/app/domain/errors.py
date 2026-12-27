from app.domain.usage import TokenUsage


class DomainError(Exception):
    """Base class for all errors the app raises on purpose."""


class InvalidTicketText(DomainError):
    """The ticket text is empty, blank or too long."""


class InvalidClassification(DomainError):
    """A classification breaks a domain rule."""


class ClassificationFailed(DomainError):
    """The classifier could not produce a valid classification.

    `usage` is what the model charged before it failed, so failed calls count too.
    """

    def __init__(self, message: str, usage: TokenUsage | None = None) -> None:
        super().__init__(message)
        self.usage = usage or TokenUsage()


class TooManyTickets(DomainError):
    """One person sent too many tickets today."""


class DailyLimitReached(DomainError):
    """The token budget for today is used up, for one user or for everybody."""


class TicketNotFound(DomainError):
    """The ticket does not exist, or this user must not know that it does."""


class NotAllowed(DomainError):
    """The user is known, but their role cannot do this."""


class InvalidMessage(DomainError):
    """The text of a reply is blank or too long."""


class InvalidStatus(DomainError):
    """A person cannot give a ticket this status."""


class AlreadyMember(DomainError):
    """The address is already on the list. Adding it again changes nothing."""


class MemberNotFound(DomainError):
    """The address is not on the list, for example because another admin removed it."""


class InvalidEmail(DomainError):
    """The text is not an email address."""
