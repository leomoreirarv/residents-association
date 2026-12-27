# Residents Association (SPA)

A small React + TypeScript page for the ticket API. Residents send a ticket and follow it. The committee sees the tickets sent to their role, with a card that depends on the `card_type` the model picked: `urgent`, `question`, `complaint` or `general`.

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

In development, Vite forwards the calls under `/api` to the API, without the prefix, so you do not need CORS. If your API uses another port:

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
  api/ticketClient.ts         Ports (SavedTicketsClient, MembersClient) + HTTP adapter. Only place that knows the API format.
  api/authClient.ts           Port (AuthClient) + HTTP adapter for login, logout and "who am I".
  api/googleButton.ts         Loads Google's script and draws its login button.
  hooks/useAction.ts          For a form: is it sending, and what went wrong.
  components/                 Shared parts: Link, PageTitle, TextBox, SubmitButton
  components/AuthGate.tsx     Shows LoginPage or the app.
  components/members/         The admin area: add people, change roles, remove people
  components/tickets/         The form for a new ticket, the lists, and one ticket (for the sender or for the committee)
  components/cards/           One card for each card type, a fallback card, and the map (index.tsx)
  lib/labels.ts               Text for priority, sentiment, responsible and card type
  lib/router.ts               The addresses of the pages, and moving between them
  App.tsx                     Picks the page for the address, and puts the pieces together. Gets the client from outside.
  main.tsx                    Composition root: builds the real client.
```

## Cards (the "generative UI" part)

The model does not build UI. It returns a value, `card_type`, and the code picks a card from a fixed menu.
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

`AuthGate` asks the API who is logged in (`GET /me`), then shows the login page or the app. It is only for the user: the API checks the login again on every call. Google's button hands a token to a callback, and the page sends it to `POST /login`. The login page does not change the address, so a link to a ticket opens after the login. When a session ends, the login page comes back and an unfinished text is kept for the same person.

## Pages

| Address | Page |
| --- | --- |
| `/` | New ticket. For the committee, a typed `/` goes to `/tickets`. |
| `/tickets` | "My tickets" for a resident, "Tickets" for a committee member, "All tickets" for an admin |
| `/tickets/12` | One ticket |
| `/people` | "Members", only for an admin |

The API decides what a person gets: everything for the people who handle the ticket (`view: "handler"`), or a short answer for the sender (`view: "sender"`). `TicketPage` shows the view that fits. The page only hides what a person cannot use.

To add a page: add the address in `lib/router.ts` and the page in `App.tsx`. Use `Link` for links, and start the page with `PageTitle`.

## Production

nginx serves the page and forwards the API calls on the same address (see the main README). Keep it that way: the browser sends the login cookie only to the address the page came from.

The API calls start with `/api`, and nginx takes the prefix away. A new API path must be added in `nginx.conf.template`. If somebody types an address of the API in the browser, such as `/api/members`, nginx sends them to the start page. This only keeps raw data off the screen. The protection is in the API, which checks the login and the role on every call.
