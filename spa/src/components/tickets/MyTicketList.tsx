import { preview, timeLabel } from "../../lib/labels";
import { ticketPath } from "../../lib/router";
import type { SavedTicket } from "../../types";
import Link from "../Link";
import StatusBadge from "./StatusBadge";

/** The list of a resident: their own words, not a summary. Newest first, as the API sends it. */
export default function MyTicketList({ tickets }: { tickets: SavedTicket[] }) {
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
