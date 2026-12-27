"""Composition root: the only place that knows all the concrete classes.

Run with:  uvicorn app.main:create --factory --reload
"""

import logging

from fastapi import FastAPI

from app.adapters.api.app import create_app
from app.adapters.auth.accounts import Accounts
from app.adapters.auth.google import GoogleVerifier
from app.adapters.auth.sessions import Sessions
from app.adapters.llm.anthropic_factory import create_anthropic_classifier
from app.adapters.tickets.sqlite_store import SqliteTicketStore
from app.adapters.usage.sqlite_store import SqliteUsageStore
from app.application.classify_ticket import ClassifyTicket
from app.application.members import Members
from app.application.sort_tickets import SortTickets
from app.application.tickets import Tickets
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
        SqliteUsageStore(settings.database_path),
        daily_limit=settings.daily_token_limit,
        daily_limit_per_user=settings.daily_token_limit_per_user,
    )
    accounts = Accounts(settings.database_path)
    sessions = Sessions(
        accounts,
        GoogleVerifier(settings.google_client_id),
        secret=settings.auth_secret.get_secret_value(),
    )
    store = SqliteTicketStore(settings.database_path)
    return create_app(
        Tickets(store, settings.daily_ticket_limit_per_user),
        SortTickets(ClassifyTicket(classifier, budget), store),
        Members(accounts),
        sessions,
        google_client_id=settings.google_client_id,
        cookie_secure=settings.cookie_secure,
    )
