# Residents Association

| Folder | What it is |
| --- | --- |
| `api/` | FastAPI + LangChain service. Saves the tickets, decides who may see and do what, and lets the model sort each new ticket for the committee. |
| `spa/` | React page that calls the API. Residents send and follow tickets, the committee answers them. |

Each folder has its own README and its own tests. The technical decisions are in [docs/ADR.md](docs/ADR.md), and how the screens should look is in [docs/DESIGN.md](docs/DESIGN.md).

## Quick start

Terminal 1, the API:

```bash
cd api
python3.12 -m venv .venv && source .venv/bin/activate
python -m pip install -r requirements-dev.txt
uvicorn app.main:create --factory --reload --port 8001
```

Terminal 2, the SPA:

```bash
cd spa
npm install
npm run dev
```

Open http://localhost:5173.

## Run with Docker

Install Docker first. On a Mac: `brew install --cask docker-desktop`, then open the Docker app once and wait until it says it is running.

```bash
cp api/.env.example api/.env     # only if you have no api/.env yet. Add ANTHROPIC_API_KEY and AUTH_SECRET.
docker compose up --build
```

In a second terminal, approve your Google address and make it an admin. An admin sees every ticket, and adds everybody else on the People page:

```bash
docker compose exec api ra accounts add ana@example.com --role chair_person
docker compose exec api ra accounts admin ana@example.com
```

| Address | What |
| --- | --- |
| http://localhost:8080 | The app (SPA) |
| http://localhost:8001/docs | API docs, for debugging |

Stop with `Ctrl + C`, or run `docker compose down`.

How it works:

- `api/Dockerfile` builds the Python service. The API key is read from `api/.env` when the container starts. It is not copied into the image.
- `spa/Dockerfile` builds the React app with Node, then serves the files with nginx. Node is not in the final image.
- nginx forwards the calls under `/api` to the API inside the Docker network, without the prefix, so the browser needs no CORS setup. Every other address, such as `/tickets/12`, is a page.
- The accounts, token counts and tickets are in the `usage-data` volume. `docker compose down` keeps it, `docker compose down -v` deletes it.
- Compose starts the SPA only after the API passes its health check.

Docker is optional. The quick start above still works without it.

## Deploy to Fly.io

Two Fly apps: the API (private, no public address) and the SPA (public).
nginx in the SPA app forwards the API calls over Fly's private network. The browser needs no CORS setup. Anyone can open the page, but only approved people can log in with Google and send tickets.

```bash
brew install flyctl
fly auth login
```

App names are unique on Fly. If `ra-tickets-api` or `ra-tickets-spa` is taken, change the names in `api/fly.toml`, `spa/fly.toml` and `API_UPSTREAM` in `spa/fly.toml`.

The login needs a Google OAuth client of type **Web application**, from https://console.cloud.google.com/auth/clients. Its public client ID is `GOOGLE_CLIENT_ID` in `api/fly.toml`. The client secret is not used. Under **Authorized JavaScript origins**, list every address the page opens on:

```
https://ra-tickets-spa.fly.dev
http://localhost
http://localhost:5173
http://localhost:8080
```

**1. The API**

```bash
cd api
fly apps create ra-tickets-api
fly secrets set ANTHROPIC_API_KEY=your-key-here --app ra-tickets-api
fly secrets set AUTH_SECRET="$(openssl rand -hex 32)" --app ra-tickets-api
fly volumes create ra_data --region lhr --size 1 --app ra-tickets-api
fly deploy --ha=false
```

`AUTH_SECRET` signs the login tokens. You never need to see it. The volume is a small disk that keeps the approved addresses, token counts and tickets between deploys. Create it only once.

Approve the first person, and make them an admin:

```bash
fly ssh console --app ra-tickets-api -C "ra accounts add ana@example.com --role chair_person"
fly ssh console --app ra-tickets-api -C "ra accounts admin ana@example.com"
```

The admin adds everybody else on the People page. The committee roles are `chair_person`, `treasurer` and `secretary`. Without `--role`, a new address is a resident, and an address that is already on the list keeps its role. `ra accounts list` and `ra accounts remove EMAIL` work the same way.

**2. The SPA**

```bash
cd ../spa
fly apps create ra-tickets-spa
fly deploy --ha=false
```

Open the address that `fly deploy` prints.

**Notes**

- **The version that saves tickets before it sorts them:** deploy the API and then the SPA, directly after each other. Between the two, the old page says "Something went wrong" after sending a ticket, although the ticket is saved, and it cannot show any ticket. Make a snapshot of the volume first (`fly volumes list --app ra-tickets-api`, then `fly volumes snapshots create VOLUME_ID`): the older API cannot work with the new table.
- **The version with the committee dashboard and the People page:** deploy the API and then the SPA, directly after each other. Between the two, the old page cannot change a ticket or add a person. Nothing is lost. Everybody who had the page open must load it again.
- When the tokens of the day are used up, tickets are still saved, but an admin must pick the role by hand. One person can send 20 tickets a day. Change that with `DAILY_TICKET_LIMIT_PER_USER`.
- The API stops calling the model after 130,000 tokens a day for everybody, or 40,000 for one person (about 30 normal tickets). Change them with `DAILY_TOKEN_LIMIT` and `DAILY_TOKEN_LIMIT_PER_USER` in `api/fly.toml`, under `[env]`.
- To see who used how many tokens in the last 7 days: `fly ssh console --app ra-tickets-api -C "ra usage_report"`. In Docker: `docker compose exec api ra usage_report`
- nginx allows 6 tickets per minute for each client, because every ticket costs a model call. It allows 5 logins per minute, because each login makes the API contact Google.
- The SPA machine stops when nobody uses it. The first request starts it again and takes a few seconds. The API machine stays on.
- Fly bills for what you use. Check the billing page and set a spending alert. Also set a spending limit in your Anthropic account.

