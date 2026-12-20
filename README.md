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
