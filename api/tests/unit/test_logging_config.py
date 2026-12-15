import logging

import pytest

from app.logging_config import configure_logging


@pytest.fixture(autouse=True)
def restore_root_logger():
    root = logging.getLogger()
    handlers, level = root.handlers[:], root.level
    yield
    root.handlers[:] = handlers
    root.setLevel(level)


def test_sets_the_root_log_level():
    configure_logging("DEBUG")

    assert logging.getLogger().level == logging.DEBUG


def test_level_is_case_insensitive():
    configure_logging("warning")

    assert logging.getLogger().level == logging.WARNING


def test_unknown_level_is_rejected():
    with pytest.raises(ValueError):
        configure_logging("LOUD")
