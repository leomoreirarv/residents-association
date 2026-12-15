class DomainError(Exception):
    """Base class for all errors the app raises on purpose."""


class InvalidTicketText(DomainError):
    """The ticket text is empty or blank."""


class InvalidClassification(DomainError):
    """A classification breaks a domain rule."""


class ClassificationFailed(DomainError):
    """The classifier could not produce a valid classification."""
