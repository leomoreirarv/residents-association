import { useState } from "react";
import type { ApiClient } from "./api/ticketClient";
import type { Session } from "./components/AuthGate";
import ChatComposer from "./components/ChatComposer";
import ChatExchange from "./components/ChatExchange";
import MembersPage from "./components/members/MembersPage";
import TicketsPage from "./components/tickets/TicketsPage";
import { useChat } from "./hooks/useChat";
import { handlesTickets } from "./lib/roles";
import "./App.css";

interface Props extends Session {
  /** The client comes from outside (see main.tsx), so tests can pass a fake one. */
  client: ApiClient;
}

type View = "write" | "tickets" | "members";

export default function App({ client, user, onSessionEnded, onUserChanged }: Props) {
  const committee = handlesTickets(user);
  const [view, setView] = useState<View>(committee ? "tickets" : "write");
  const { exchanges, isSending, send } = useChat(client, onSessionEnded);

  const ticketsLabel = user.isAdmin ? "All tickets" : committee ? "Tickets" : "My tickets";
  const tabs: [View, string][] = [
    ["write", "New ticket"],
    ["tickets", ticketsLabel],
  ];
  if (committee) tabs.reverse();
  if (user.isAdmin) tabs.push(["members", "Members"]);

  return (
    <main className="app">
      <header className="app__header">
        <h1 className="app__title">
          <span className="app__logo" aria-hidden="true"></span>RA Assistant
        </h1>
        <nav className="app__nav" aria-label="Pages">
          {tabs.map(([name, label]) => (
            <button
              key={name}
              type="button"
              className="button"
              aria-current={view === name ? "page" : undefined}
              onClick={() => setView(name)}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* Hidden, not removed, so the text and the answers are still there after a look at the tickets. */}
      <div className="app__view" hidden={view !== "write"}>
        <p className="app__subtitle">
          Tell the Residents Association what is on your mind. I will sort your message and write a
          short reply. The committee can read your ticket and see your email address.
        </p>

        <ChatComposer disabled={isSending} onSend={send} />

        <section className="app__exchanges" aria-live="polite" aria-label="Conversation">
          {exchanges.length === 0 && (
            <p className="app__empty">Write a message above and the answer will appear here.</p>
          )}
          {exchanges.map((exchange) => (
            <ChatExchange key={exchange.id} exchange={exchange} />
          ))}
        </section>
      </div>

      {/* Mounted again on each visit, so the list is always fresh. */}
      {view === "tickets" && (
        <TicketsPage client={client} committee={committee} onSessionEnded={onSessionEnded} />
      )}
      {view === "members" && (
        <MembersPage
          client={client}
          ownEmail={user.email}
          onOwnRoleChanged={onUserChanged}
          onSessionEnded={onSessionEnded}
        />
      )}
    </main>
  );
}
