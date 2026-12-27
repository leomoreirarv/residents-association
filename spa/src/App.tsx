import { Fragment, useCallback, useLayoutEffect, useState, type ReactNode } from "react";
import type { ApiClient } from "./api/ticketClient";
import type { Session } from "./components/AuthGate";
import CommitteeTicketsPage from "./components/committee/CommitteeTicketsPage";
import type { PageLink } from "./components/frame/PageLinks";
import ResidentHeader from "./components/frame/ResidentHeader";
import SideMenu from "./components/frame/SideMenu";
import MembersPage from "./components/members/MembersPage";
import PageTitle from "./components/PageTitle";
import MyTicketsPage from "./components/tickets/MyTicketsPage";
import NewTicketPage from "./components/tickets/NewTicketPage";
import TicketPage from "./components/tickets/TicketPage";
import { handlesTickets } from "./lib/roles";
import { navigate, replacePage, toRoute, useAddress, type Route } from "./lib/router";
import { useTheme, type Theme } from "./lib/theme";
import type { TicketDetail } from "./types";
import "./App.css";

interface Props extends Session {
  /** The client comes from outside (see main.tsx), so tests can pass a fake one. */
  client: ApiClient;
}

export default function App({ client, user, onSessionEnded, onUserChanged, ...session }: Props) {
  const { path: typedPath, query, visit } = useAddress();
  const [draft, setDraft] = useState("");
  // Replies that are not sent, by ticket number. Like the draft, a log out clears them.
  const [replies, setReplies] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const shared = { client, onSessionEnded };
  const committee = handlesTickets(user);
  // The committee starts on its tickets. "New ticket" has a visit, so it still opens the form.
  const startOnTickets = committee && typedPath === "/" && !visit;
  // Used at once, so the form never shows and the title keeps its focus.
  const path = startOnTickets ? "/tickets" : typedPath;
  const route = toRoute(path);
  useLayoutEffect(() => {
    if (startOnTickets) replacePage("/tickets");
  }, [startOnTickets]);

  // The filters of the last list, so that "Back to tickets" returns to the same tickets.
  const [listQuery, setListQuery] = useState("");
  if (route.page === "tickets" && query !== listQuery) setListQuery(query);

  // For one ticket, the answer of the API decides. Until then, the theme stays as it is.
  const [theme, setTheme] = useState<Theme>(committee ? "committee" : "resident");
  const next = !committee ? "resident" : (themeOf(route) ?? theme);
  if (next !== theme) setTheme(next);
  useTheme(next);
  const onView = useCallback((view: TicketDetail["view"]) => {
    setTheme(view === "handler" ? "committee" : "resident");
  }, []);

  // Belongs to one visit of the list, and is gone after it.
  const [notice, setNotice] = useState<{ text: string; visit: number }>();
  if (notice && notice.visit !== visit) setNotice(undefined);

  /** The ticket went to another role, and this person cannot work on it any more. */
  function leaveTicket(text: string): void {
    setNotice({ text, visit: navigate(`/tickets${listQuery}`) });
  }

  const myTickets = committee ? "My own tickets" : "My tickets";

  function page(): ReactNode {
    switch (route.page) {
      case "new":
        return <NewTicketPage {...shared} text={draft} onTextChange={setDraft} />;
      case "mine":
        return <MyTicketsPage {...shared} title={myTickets} />;
      case "tickets":
        if (!committee) return <MyTicketsPage {...shared} title={myTickets} />;
        return (
          <CommitteeTicketsPage
            {...shared}
            user={user}
            query={query}
            search={search}
            onSearch={setSearch}
            notice={notice?.text}
          />
        );
      case "ticket":
        return (
          <TicketPage
            {...shared}
            id={route.id}
            isAdmin={user.isAdmin}
            listHref={`/tickets${listQuery}`}
            replyText={replies[route.id] ?? ""}
            onReplyChange={(text) => setReplies((all) => ({ ...all, [route.id]: text }))}
            onView={onView}
            onLeave={leaveTicket}
          />
        );
      case "people":
        if (!user.isAdmin) return <NotFoundPage />;
        return <MembersPage {...shared} ownEmail={user.email} onOwnRoleChanged={onUserChanged} />;
      default:
        return <NotFoundPage />;
    }
  }

  // One ticket belongs to a list, but it is not the page of the list.
  const list = committee && next === "resident" ? "/my-tickets" : "/tickets";
  function link(href: string, label: string): PageLink {
    const inside = route.page === "ticket" && href === list;
    return { href, label, current: href === path ? "page" : inside ? "true" : undefined };
  }
  const newTicket = link("/", "New ticket");
  // From the menu, the list starts without filters. The search is one of them.
  const allTickets = (label: string) => ({
    ...link("/tickets", label),
    onOpen: () => setSearch(""),
  });

  const menuLinks = [
    allTickets(user.isAdmin ? "All tickets" : "Tickets"),
    newTicket,
    link("/my-tickets", myTickets),
    ...(user.isAdmin ? [link("/people", "Members")] : []),
  ];
  const residentLinks = committee
    ? [newTicket, link("/my-tickets", myTickets), allTickets("Committee tickets")]
    : [newTicket, link("/tickets", myTickets)];

  return (
    <div className={`app app--${next}`}>
      {next === "committee" ? (
        <SideMenu {...session} user={user} links={menuLinks} />
      ) : (
        <ResidentHeader {...session} user={user} links={residentLinks} />
      )}
      <main id="content" className="app__content">
        {/* The key opens every visit fresh: a list is up to date, and "New ticket" is a new form. */}
        <Fragment key={`${visit} ${path}`}>{page()}</Fragment>
      </main>
    </div>
  );
}

/** The theme of a page, for the committee. undefined for one ticket: it can be either. */
function themeOf({ page }: Route): Theme | undefined {
  if (page === "ticket") return undefined;
  return page === "new" || page === "mine" ? "resident" : "committee";
}

function NotFoundPage() {
  return (
    <div className="page">
      <PageTitle title="Page not found" />
      <p>There is no page at this address. Choose one of the links.</p>
    </div>
  );
}
