# Residents Association API

Residents send tickets and follow them. The committee answers them. For each new ticket, a model writes a priority, a summary (300 characters or less), the tone and a card type for the committee, and picks the responsible role.

Tone (`sentiment`): `low` is negative, `normal` is neutral, `high` is positive.

## Layers

```
app/
  domain/         Pure rules: enums, TicketClassification, access.py, errors. No imports from other layers.
  application/    Use cases and ports. Knows only the domain.
                  ClassifyTicket asks the model, SortTickets does it after the answer.
                  TokenBudget stops model calls when the daily tokens are used up.
                  Members holds the rules of the admin area.
                  Tickets saves them, and asks domain/access.py who can see and do what.
  adapters/
    llm/          LangChain + Anthropic. Implements the port.
    auth/         Google token check, approved addresses (SQLite) and login tokens (JWT).
    tickets/      SQLite. Saves the tickets and the replies.
    usage/        SQLite. Remembers the tokens of each user and day.
    api/          FastAPI. Calls the use case.
  config.py       Settings from .env
  main.py         Composition root: the only place that builds the real objects.
```

Dependencies point inward: `adapters -> application -> domain`.
To replace the model provider, write a new class with `classify(text)` and change `main.py`.
To replace FastAPI, write a new adapter that calls `Tickets` and `SortTickets`.

## Run

```bash
python3.12 -m venv .venv && source .venv/bin/activate
python -m pip install -r requirements-dev.txt
cp .env.example .env        # then add your key and AUTH_SECRET
python -m app.accounts add ana@example.com --role chair_person
uvicorn app.main:create --factory --reload --port 8001
```

The SPA in `../spa` expects the API on port 8001. Use another port if you prefer, and set `API_PROXY_TARGET` for the SPA.

Then log in on the page. `/ticket` only works with a login, so there is no plain `curl` example.

`POST /ticket` with `{"text": "..."}` saves the ticket and answers at once:

```json
{
  "id": 12,
  "message": "Thank you. We received your ticket #12 and the committee will review it."
}
```

Errors: `401` without a valid login, `422` for an empty, invalid or too long text (2000 characters), `429` with `"code": "daily_limit"` after 20 tickets from one person in a day (`DAILY_TICKET_LIMIT_PER_USER`).

After the answer, the model sorts the ticket. If that fails, or the daily tokens are used up, the ticket stays "Not sorted" until an admin picks the role. If the API stops during the work, the next start tries again, three times at most. See `app/application/sort_tickets.py`.

## Tickets, statuses and replies

| Call | What | Who |
| --- | --- | --- |
| `GET /tickets` | The list, newest first | Resident: their own. Committee: sent to their role, plus their own. Admin: all. |
| `GET /tickets/{id}` | One ticket with its messages and its history | The same |
| `POST /tickets/{id}/messages` | Reply, `{"text": "..."}` | The same |
| `PATCH /tickets/{id}` | Change the status, send it to another role, or both: `{"status": "acting", "responsible": "treasurer"}` | Admin, or the role the ticket was sent to |

Statuses: `new` (set by the app), `under_review`, `acting`, `postponed`, `rejected`, `closed`.

`PATCH` saves everything or nothing, and leaves a missing value as it is. The answer is the ticket, or `204` without a body when you cannot see it any more.

There are two kinds of answers about a ticket. `view` says which one it is:

- `handler`, for the role it was sent to and the admins: everything. `can_change_status` and `can_forward` say what you may do. `responsible` and `classification` are `null` when the ticket is not sorted. `as_admin: true` means that the person signs as "Admin", not with their role.
- `sender`, for the person who sent it: number, status, text and times. Messages and status changes are `by` `"you"` or `"committee"`. There is nothing from the model, no role, no address, and not that the ticket was sent to another role.

Errors: `404` when the ticket does not exist or you may not see it, `403` when you may see it but not do this, `422` for a blank or too long reply (2000 characters), an unknown status or an unknown role.

The rules are in `app/domain/access.py`. The tickets are in the same SQLite file as the accounts and hold personal data. Nothing deletes them yet.

## Login

1. Google's button gives the page an ID token. The page sends it to `POST /login`.
2. The API checks Google's signature and that the token was made for our client ID. Then it looks for the address on our list. A valid Google account that is not on the list gets `403`.
3. The API sets a cookie with its own signed token (JWT), valid for 8 hours. JavaScript cannot read the cookie.

The first login ties the address to that Google account, by Google's permanent id. If the address moves to somebody else later, they do not get in. `remove` and `add` the address to start again.

`POST /logout` removes the cookie. `GET /me` returns the address, the role and if the person is an admin. `GET /config` returns the public client ID.

An endpoint is protected when it has a `CurrentUser` argument. That is the route guard: FastAPI runs it before the endpoint, and it answers `401`.

Each account has a role: `resident`, `chair_person`, `treasurer` or `secretary`. The last three are the committee. Each of them handles the tickets sent to their role.

An account can also be an **admin**, separate from its role. An admin sees and handles every ticket, and manages the accounts on the People page. Everybody else gets `403`. Only the command line can make somebody an admin.

| Call | What |
| --- | --- |
| `GET /members` | Everybody who can log in |
| `POST /members` | Add a person, `{"email": "...", "role": "secretary"}`. `409` when the address is already on the list. |
| `PUT /members` | Change the role of a person, with the same body. `404` when the address is not on the list. |
| `POST /members/remove` | Remove a person, `{"email": "..."}`. `403` for an admin. |

Adding never changes a role, and a new role never adds a person. So two admins who work at the same time cannot undo each other's work by accident.

```bash
python -m app.accounts add ben@example.com    # a resident, or keeps the role of an existing account
python -m app.accounts add ana@example.com --role chair_person   # also changes the role of an existing account
python -m app.accounts admin ana@example.com                     # sees all tickets and the People page, --off takes it away
python -m app.accounts list
python -m app.accounts remove ben@example.com # ends their session at once
```

## Token limit and usage

All tickets together can spend `DAILY_TOKEN_LIMIT` model tokens a day (130,000 by default, about 100 normal tickets). One person can spend `DAILY_TOKEN_LIMIT_PER_USER` (40,000, about 30 tickets). The day starts at 00:00 UTC. Each ticket reserves 3,000 tokens until its real cost is known, so the last few tickets of the day can be refused slightly early.

The counts are in a SQLite file (`DATABASE_PATH`). The usage table holds email addresses and numbers, never ticket texts. The log shows a warning from 80% of the limit. To see the last 7 days:

```bash
python -m app.usage_report
```

## Test

```bash
python -m pytest
ruff check .
```

All tests are unit tests. They use fakes, so they need no network and no API key.
