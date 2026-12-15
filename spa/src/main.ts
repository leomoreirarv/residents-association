import { createApp } from "vue";
import { createTicketClient } from "./api/ticketClient";
import App from "./App.vue";
import "./style.css";

// Composition root: the only place that builds the real API client.
const client = createTicketClient({ baseUrl: import.meta.env.VITE_API_BASE_URL ?? "" });

createApp(App, { client }).mount("#app");
