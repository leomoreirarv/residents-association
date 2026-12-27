import logging
import traceback
from pathlib import Path

LOG_FORMAT = "%(asctime)s %(levelname)s %(name)s: %(message)s"


def configure_logging(level: str) -> None:
    numeric = logging.getLevelNamesMapping().get(level.upper())
    if numeric is None:
        raise ValueError(f"Unknown log level: {level}")
    logging.basicConfig(level=numeric, format=LOG_FORMAT, force=True)
    # With DEBUG, this library logs the whole request, with the text of the ticket.
    logging.getLogger("anthropic").setLevel(max(numeric, logging.INFO))


def places(error: BaseException) -> str:
    """Where an error happened, without its message: that can hold what somebody wrote."""
    frames = traceback.extract_tb(error.__traceback__)
    return " > ".join(f"{Path(f.filename).name}:{f.lineno} {f.name}" for f in frames[-5:])
