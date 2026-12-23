import type { TicketClient } from "./api/ticketClient";
import ChatComposer from "./components/ChatComposer";
import ChatExchange from "./components/ChatExchange";
import { useChat } from "./hooks/useChat";
import "./App.css";

interface Props {
  /** The client comes from outside (see main.tsx), so tests can pass a fake one. */
  client: TicketClient;
  onSessionEnded: () => void;
}

export default function App({ client, onSessionEnded }: Props) {
  const { exchanges, isSending, send } = useChat(client, onSessionEnded);

  return (
    <main className="app">
      <header className="app__header">
        <h1 className="app__title">
          <span className="app__logo" aria-hidden="true"></span>RA Assistant
        </h1>
        <p className="app__subtitle">
          Tell the Residents Association what is on your mind. I will sort your message and
          write a short reply.
        </p>
      </header>

      <ChatComposer disabled={isSending} onSend={send} />

      <section className="app__exchanges" aria-live="polite" aria-label="Conversation">
        {exchanges.length === 0 && (
          <p className="app__empty">Write a message above and the answer will appear here.</p>
        )}
        {exchanges.map((exchange) => (
          <ChatExchange key={exchange.id} exchange={exchange} />
        ))}
      </section>
    </main>
  );
}
