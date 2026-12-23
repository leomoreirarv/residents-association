# RA Ticket Classifier

| Folder | What it is |
| --- | --- |
| `api/` | FastAPI + LangChain service. `POST /ticket` sorts a message and writes a short reply. |
| `spa/` | React chat page (dark mode) that calls the API. It shows a card for each ticket type. |

Each folder has its own README and its own tests.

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
cp api/.env.example api/.env     # only if you have no api/.env yet. Add your ANTHROPIC_API_KEY.
docker compose up --build
```

| Address | What |
| --- | --- |
| http://localhost:8080 | The app (SPA) |
| http://localhost:8001/docs | API docs, for debugging |

Stop with `Ctrl + C`, or run `docker compose down`.

How it works:

- `api/Dockerfile` builds the Python service. The API key is read from `api/.env` when the container starts. It is not copied into the image.
- `spa/Dockerfile` builds the React app with Node, then serves the files with nginx. Node is not in the final image.
- nginx forwards `POST /ticket` to the API inside the Docker network, so the browser needs no CORS setup.
- Compose starts the SPA only after the API passes its health check.

Docker is optional. The quick start above still works without it.

## Deploy to Fly.io

Two Fly apps: the API (private, no public address) and the SPA (public, with a password).
nginx in the SPA app asks for the password and forwards `POST /ticket` to the API over Fly's private network. The browser needs no CORS setup.

```bash
brew install flyctl
fly auth login
```

App names are unique on Fly. If `ra-tickets-api` or `ra-tickets-spa` is taken, change the names in `api/fly.toml`, `spa/fly.toml` and `API_UPSTREAM` in `spa/fly.toml`.

**1. The API**

```bash
cd api
fly apps create ra-tickets-api
fly secrets set ANTHROPIC_API_KEY=your-key-here --app ra-tickets-api
fly volumes create ra_data --region lhr --size 1 --app ra-tickets-api
fly deploy --ha=false
```

The volume is a small disk that keeps the token counts between deploys. Create it only once.

**2. The SPA**

Make a password hash. The command asks you to type the password:

```bash
openssl passwd -apr1
```

```bash
cd ../spa
fly apps create ra-tickets-spa
fly secrets set BASIC_AUTH_HASH='paste-the-hash-here' --app ra-tickets-spa
fly deploy --ha=false
```

The user name is `committee` (see `BASIC_AUTH_USER` in `spa/fly.toml`). Open the address that `fly deploy` prints.

**Notes**

- The SPA container does not start without a password. `DISABLE_AUTH=1` turns the check off. docker compose sets it for local use only. Never set it on Fly.
- The API stops calling the model after 130,000 tokens a day, about 100 normal tickets. Change it with `DAILY_TOKEN_LIMIT` in `api/fly.toml`, under `[env]`.
- To see who used how many tokens in the last 7 days: `fly ssh console --app ra-tickets-api -C "ra usage_report"`. In Docker: `docker compose exec api ra usage_report`
- nginx allows 6 tickets per minute for each client, because every ticket costs a model call.
- The SPA machine stops when nobody uses it. The first request starts it again and takes a few seconds. The API machine stays on.
- Fly bills for what you use. Check the billing page and set a spending alert. Also set a spending limit in your Anthropic account.

