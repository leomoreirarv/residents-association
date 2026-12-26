import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { renderGoogleButton } from "./api/googleButton";
import { createTicketClient } from "./api/ticketClient";
import { createAuthClient } from "./api/authClient";
import App from "./App";
import AuthGate from "./components/AuthGate";
import "./style.css";

// Composition root: the only place that builds the real API clients.
// The API is on the same address as the page, so the browser sends the login cookie by itself.
const client = createTicketClient();
const auth = createAuthClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthGate auth={auth} renderButton={renderGoogleButton}>
      {(user, onSessionEnded) => (
        <App client={client} user={user} onSessionEnded={onSessionEnded} />
      )}
    </AuthGate>
  </StrictMode>,
);
