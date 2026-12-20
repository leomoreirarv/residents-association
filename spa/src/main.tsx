import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createTicketClient } from "./api/ticketClient";
import App from "./App";
import "./style.css";

// Composition root: the only place that builds the real API client.
const client = createTicketClient({ baseUrl: import.meta.env.VITE_API_BASE_URL ?? "" });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App client={client} />
  </StrictMode>,
);
