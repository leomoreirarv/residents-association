import type { SavedTicketsClient } from "../../api/ticketClient";
import { useTickets } from "../../hooks/useTickets";
import { preview, timeLabel } from "../../lib/labels";
import { ticketPath } from "../../lib/router";
import type { SavedTicket } from "../../types";
import Link from "../Link";
import LoadError from "../LoadError";
import PageTitle from "../PageTitle";
import StatusLine from "../StatusLine";
import StatusBadge from "./StatusBadge";
import "./tickets.css";

interface Props {
  title: string;
  client: SavedTicketsClient;
  onSessionEnded: () => void;
}

/** The tickets that this person sent. Also for the committee, who can send tickets too. */
export default function MyTicketsPage({ title, client, onSessionEnded }: Props) {
  const { tickets, error, load } = useTickets(client, onSessionEnded);

  return (
    <div className="page">
      <PageTitle title={title} />
      <StatusLine text={!tickets && !error && "Loading tickets"} />
      {error && <LoadError message={error} onRetry={load} />}
      {tickets && (
        <MyTicketList
          tickets={tickets.filter((ticket) => ticket.view === "sender" || ticket.mine)}
        />
      )}
    </div>
  );
}

/** Their own words, not a summary. Newest first, as the API sends it. */
function MyTicketList({ tickets }: { tickets: SavedTicket[] }) {
  if (tickets.length === 0) {
    return (
      <p className="note">
        You have no tickets yet. Write one under{" "}
        <Link className="link" href="/">
          New ticket
        </Link>
        .
      </p>
    );
  }

  return (
    <ul className="tickets__list">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <Link className="row" href={ticketPath(ticket.id)}>
            <span>
              <StatusBadge status={ticket.status} />
            </span>
            <span className="row__text">{preview(ticket.text)}</span>
            <span className="meta">
              #{ticket.id}, last change{" "}
              <time dateTime={ticket.updatedAt}>{timeLabel(ticket.updatedAt)}</time>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
