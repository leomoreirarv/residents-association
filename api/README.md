# RA Ticket Classifier

`POST /ticket` takes a free text ticket. It returns a priority, a summary (300 characters or less), a responsible person, the sentiment of the resident and a short generic reply (500 characters or less).

Sentiment: `low` is negative, `normal` is neutral, `high` is positive.

## Layers

```
app/
  domain/         Pure rules: enums, TicketClassification, errors. No imports from other layers.
  application/    Use case (ClassifyTicket) and the port (TicketClassifier). Knows only the domain.
                  TokenBudget stops model calls when the daily tokens are used up.
  adapters/
    llm/          LangChain + Anthropic. Implements the port.
    usage/        SQLite. Remembers the tokens of each user and day.
    api/          FastAPI. Calls the use case.
  config.py       Settings from .env
  main.py         Composition root: the only place that builds the real objects.
```

Dependencies point inward: `adapters -> application -> domain`.
To replace the model provider, write a new class with `classify(text)` and change `main.py`.
To replace FastAPI, write a new adapter that calls `ClassifyTicket.execute`.

## Run

```bash
python3.12 -m venv .venv && source .venv/bin/activate
python -m pip install -r requirements-dev.txt
cp .env.example .env        # then add your key
uvicorn app.main:create --factory --reload --port 8001
```

The SPA in `../spa` expects the API on port 8001. Use another port if you prefer, and set `API_PROXY_TARGET` for the SPA.

```bash
curl -X POST localhost:8001/ticket -H "Content-Type: application/json" \
  -d '{"text": "Water is coming through the ceiling in the car park."}'
```

Response:

```json
{
  "ticket_priority": "high",
  "ticket_summary": "...",
  "ticket_responsible": "chair_person",
  "ticket_sentiment": "low",
  "ticket_reply": "I am sorry to hear about this experience. ..."
}
```

Errors: `422` for an empty, invalid or too long text (2000 characters), `429` when the daily token limit is reached, `502` if the model call fails.

## Token limit and usage

All tickets together can spend `DAILY_TOKEN_LIMIT` model tokens a day (130,000 by default, about 100 normal tickets). The day starts at 00:00 UTC. Each ticket reserves 3,000 tokens until its real cost is known, so the last few tickets of the day can be refused slightly early.

The counts are in a SQLite file (`DATABASE_PATH`). It holds user names and numbers, never ticket texts. The log shows a warning from 80% of the limit. To see the last 7 days:

```bash
python -m app.usage_report
```

## Test

```bash
python -m pytest
ruff check .
```

All tests are unit tests. They use fakes, so they need no network and no API key.
