import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// First, so that the styles of a component win over the shared ones.
import "./themes.css";
import "./style.css";
import { renderGoogleButton } from "./api/googleButton";
import { createTicketClient } from "./api/ticketClient";
import { createAuthClient } from "./api/authClient";
import App from "./App";
import AuthGate from "./components/AuthGate";

// Composition root: the only place that builds the real API clients.
// The API is on the same address as the page, so the browser sends the login cookie by itself.
// The prefix keeps the API apart from the pages: /tickets is a page, /api/tickets is data.
const baseUrl = "/api";
const client = createTicketClient({ baseUrl });
const auth = createAuthClient({ baseUrl });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthGate auth={auth} renderButton={renderGoogleButton}>
      {(session) => <App client={client} {...session} />}
    </AuthGate>
  </StrictMode>,
);
