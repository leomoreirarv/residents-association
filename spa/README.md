# RA Assistant (SPA)

A small React + TypeScript chat page for the RA ticket API. The user writes a message in the textarea and presses **Send** (or Enter). The answer appears underneath as a card. The card depends on the `ticket_card_type` the API returns: `urgent`, `question`, `complaint` or `general`. The reply, summary and labels are on every card.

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

In development, Vite forwards the API calls (`/ticket`, `/tickets`, `/members`, `/login`, `/logout`, `/me`, `/config`) to the API, so you do not need CORS. If your API uses another port:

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
  types.ts                    Types the UI uses (TicketResult, CardType)
  api/ticketClient.ts         Ports (TicketClient, SavedTicketsClient, MembersClient) + HTTP adapter. Only place that knows the API format.
  api/authClient.ts           Port (AuthClient) + HTTP adapter for login, logout and "who am I".
  api/googleButton.ts         Loads Google's script and draws its login button.
  hooks/useChat.ts            Chat state and rules (a React hook). Depends on the TicketClient port only.
  components/                 ChatComposer (input), ChatExchange (one message and its answer)
  components/AuthGate.tsx     Shows LoginPage or the app.
  components/members/         The admin area: add people, change roles, remove people
  components/tickets/         The list of saved tickets, one ticket, the status form and the reply form
  components/cards/           One card for each card type, a fallback card, and the map (index.tsx)
  lib/labels.ts               Text for priority, sentiment, responsible and card type
  App.tsx                     Puts the pieces together. Gets the client from outside.
  main.tsx                    Composition root: builds the real client.
```

## Cards (the "generative UI" part)

The model does not build UI. It returns a value, `ticket_card_type`, and the code picks a card from a fixed menu.
This is a map from key to component, like a router where the model picks the route.

```tsx
// src/components/cards/index.tsx
export const cardComponents = {
  urgent: UrgentCard,
  question: QuestionCard,
  complaint: ComplaintCard,
  general: GeneralCard,
};
```

- The API client accepts only the four known values. Any other value is an "unexpected response" error.
- `TicketCard` still falls back to `FallbackCard` if a value is not in the map. This protects the page if you add a type in the client but forget the card.
- To add a card type: add it in `types.ts` and `api/ticketClient.ts`, make a card component, and add one line to the map.

Every layer is tested with fakes. No test needs a running API.

## Login

`AuthGate` asks the API who is logged in (`GET /me`), then shows the login page or the app. It is only for the user: the API checks the login again on every ticket. Google's button hands a token to a callback, and the page sends it to `POST /login`. When a session ends, the login page comes back and the conversation is kept for the same person.

## Tickets

A resident sees "New ticket" and "My tickets". A committee member sees "Tickets" first: the ones sent to their role, plus their own. An admin sees "All tickets" first, and "Members", whatever their role is. The status form shows only when the API says so (`can_change_status`). The page only hides what a person cannot use. The API checks the role on every request.

## Production

nginx serves the page and forwards the API calls on the same address (see the main README). Keep it that way: the browser sends the login cookie only to the address the page came from.

If somebody types an API address in the browser, such as `/members`, nginx sends them to the start page. This only keeps raw data off the screen. The protection is in the API, which checks the login and the role on every call.
