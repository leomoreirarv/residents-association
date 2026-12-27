import { Fragment, useLayoutEffect, useState, type ReactNode } from "react";
import type { ApiClient } from "./api/ticketClient";
import type { Session } from "./components/AuthGate";
import Link from "./components/Link";
import MembersPage from "./components/members/MembersPage";
import PageTitle, { APP_NAME } from "./components/PageTitle";
import NewTicketPage from "./components/tickets/NewTicketPage";
import TicketPage from "./components/tickets/TicketPage";
import TicketsPage from "./components/tickets/TicketsPage";
import { handlesTickets } from "./lib/roles";
import { replacePage, toRoute, useAddress } from "./lib/router";
import "./App.css";

interface Props extends Session {
  /** The client comes from outside (see main.tsx), so tests can pass a fake one. */
  client: ApiClient;
}

export default function App({ client, user, onSessionEnded, onUserChanged }: Props) {
  const address = useAddress();
  const { visit } = address;
  const [draft, setDraft] = useState("");
  const shared = { client, onSessionEnded };
  const committee = handlesTickets(user);
  // The committee starts on its tickets. "New ticket" has a visit, so it still opens the form.
  const startOnTickets = committee && address.path === "/" && !visit;
  // Used at once, so the form never shows and the title keeps its focus.
  const path = startOnTickets ? "/tickets" : address.path;
  useLayoutEffect(() => {
    if (startOnTickets) replacePage("/tickets");
  }, [startOnTickets]);

  const ticketsLabel = user.isAdmin ? "All tickets" : committee ? "Tickets" : "My tickets";
  const tabs: [string, string][] = [
    ["/", "New ticket"],
    ["/tickets", ticketsLabel],
  ];
  if (committee) tabs.reverse();
  if (user.isAdmin) tabs.push(["/people", "Members"]);

  function page(): ReactNode {
    const route = toRoute(path);
    if (route.page === "new") {
      return <NewTicketPage {...shared} text={draft} onTextChange={setDraft} />;
    }
    if (route.page === "tickets") {
      return <TicketsPage {...shared} title={ticketsLabel} committee={committee} />;
    }
    if (route.page === "ticket") return <TicketPage {...shared} id={route.id} />;
    if (route.page === "people" && user.isAdmin) {
      return <MembersPage {...shared} ownEmail={user.email} onOwnRoleChanged={onUserChanged} />;
    }
    return <NotFoundPage />;
  }

  function current(tab: string): "page" | "true" | undefined {
    if (path === tab) return "page";
    // One ticket belongs to the tab, but it is not the page of the tab.
    return tab === "/tickets" && path.startsWith("/tickets/") ? "true" : undefined;
  }

  return (
    <main className="app">
      <header className="app__header">
        <p className="app__name">
          <span className="app__logo" aria-hidden="true"></span>
          {APP_NAME}
        </p>
        <nav className="app__nav" aria-label="Pages">
          {tabs.map(([href, label]) => (
            <Link key={href} href={href} className="button" aria-current={current(href)}>
              {label}
            </Link>
          ))}
        </nav>
      </header>
      {/* The key opens every visit fresh: a list is up to date, and "New ticket" is a new form. */}
      <Fragment key={`${visit} ${path}`}>{page()}</Fragment>
    </main>
  );
}

function NotFoundPage() {
  return (
    <div className="page">
      <PageTitle title="Page not found" />
      <p>There is no page at this address. Choose one at the top.</p>
    </div>
  );
}
