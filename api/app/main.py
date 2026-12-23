"""Composition root: the only place that knows all the concrete classes.

Run with:  uvicorn app.main:create --factory --reload
"""

import logging

from fastapi import FastAPI

from app.adapters.api.app import create_app
from app.adapters.llm.anthropic_factory import create_anthropic_classifier
from app.adapters.usage.sqlite_store import SqliteUsageStore
from app.application.classify_ticket import ClassifyTicket
from app.application.token_budget import TokenBudget
from app.config import Settings
from app.logging_config import configure_logging

logger = logging.getLogger(__name__)


def create() -> FastAPI:
    settings = Settings()
    configure_logging(settings.log_level)
    logger.info(
        "Starting with model=%s, log_level=%s", settings.anthropic_model, settings.log_level
    )
    classifier = create_anthropic_classifier(
        api_key=settings.anthropic_api_key.get_secret_value(),
        model=settings.anthropic_model,
    )
    budget = TokenBudget(
        SqliteUsageStore(settings.database_path), daily_limit=settings.daily_token_limit
    )
    return create_app(ClassifyTicket(classifier, budget))
