# RA Ticket Classifier

| Folder | What it is |
| --- | --- |
| `api/` | FastAPI + LangChain service. `POST /ticket` sorts a message and writes a short reply. |
| `spa/` | Vue 3 chat page (dark mode) that calls the API. |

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
