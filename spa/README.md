# RA Assistant (SPA)

A small Vue 3 chat page for the RA ticket API. The user writes a message in the textarea and presses **Send** (or Enter). The reply, summary and labels appear underneath.

## Run

Start the API first (see `../api/README.md`), on port 8001:

```bash
cd ../api && source .venv/bin/activate
uvicorn app.main:create --factory --reload --port 8001
```

Then, in a second Terminal tab:

```bash
cd spa
npm install
npm run dev
```

Open the address that Vite prints (usually http://localhost:5173).

In development, Vite forwards `/ticket` to the API, so you do not need CORS. If your API uses another port:

```bash
API_PROXY_TARGET=http://127.0.0.1:8000 npm run dev
```

## Test and build

```bash
npm test             # unit tests (Vitest)
npm run typecheck    # TypeScript check
npm run build        # type check + production build in dist/
```

## Layers

```
src/
  types.ts                 Types the UI uses (TicketResult)
  api/ticketClient.ts      Port (TicketClient) + HTTP adapter. Only place that knows the API format.
  composables/useChat.ts   Chat state and rules. Depends on the TicketClient port only.
  components/              ChatComposer (input), ChatExchange (one message and its answer)
  lib/labels.ts            Text for priority, sentiment and responsible
  App.vue                  Puts the pieces together. Gets the client from outside.
  main.ts                  Composition root: builds the real client.
```

Every layer is tested with fakes. No test needs a running API.

## Production

For a real deployment, set `VITE_API_BASE_URL` at build time (for example `https://api.example.com`). The API then needs CORS for the SPA address, or both must be served from the same domain.
