# RA Ticket Classifier

`POST /ticket` takes a free text ticket. It returns a priority, a summary (300 characters or less), a responsible person, the sentiment of the resident and a short generic reply (500 characters or less).

Sentiment: `low` is negative, `normal` is neutral, `high` is positive.

## Layers

```
app/
  domain/         Pure rules: enums, TicketClassification, errors. No imports from other layers.
  application/    Use case (ClassifyTicket) and the port (TicketClassifier). Knows only the domain.
  adapters/
    llm/          LangChain + Anthropic. Implements the port.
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

Errors: `422` for an empty or invalid body, `502` if the model call fails.

## Test

```bash
python -m pytest
ruff check .
```

All tests are unit tests. They use fakes, so they need no network and no API key.
