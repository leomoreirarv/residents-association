import { useState } from "react";
import { preview, priorityLabel, responsibleLabel, timeLabel } from "../../lib/labels";
import { ticketPath } from "../../lib/router";
import { isFinished } from "../../lib/status";
import type { Priority, SavedTicket } from "../../types";
import Link from "../Link";
import StatusBadge from "./StatusBadge";

type Filter = "open" | "finished" | "all";

const FILTERS: Record<Filter, (ticket: SavedTicket) => boolean> = {
  open: (ticket) => !isFinished(ticket.status),
  finished: (ticket) => isFinished(ticket.status),
  all: () => true,
};

const RANK: Record<Priority, number> = { high: 1, medium: 2, low: 3 };

/** Tickets without a priority come first: somebody has to look at them. My own come last. */
function rank(ticket: SavedTicket): number {
  if (ticket.view === "sender") return 4;
  return ticket.result ? RANK[ticket.result.priority] : 0;
}

/** The list of the committee. `tickets` is newest first. */
export default function TicketList({ tickets }: { tickets: SavedTicket[] }) {
  const [filter, setFilter] = useState<Filter>("open");
  // sort is stable: tickets with the same priority stay newest first.
  const shown = tickets.filter(FILTERS[filter]).sort((a, b) => rank(a) - rank(b));

  return (
    <>
      <label className="tickets__filter">
        Show
        <select
          className="select"
          value={filter}
          onChange={(event) => setFilter(event.target.value as Filter)}
        >
          <option value="open">Open tickets</option>
          <option value="finished">Rejected and closed</option>
          <option value="all">All tickets</option>
        </select>
      </label>

      {shown.length === 0 && (
        <p className="note">No tickets here. Choose another option under Show.</p>
      )}

      <ul className="tickets__list">
        {shown.map((ticket) => (
          <li key={ticket.id}>
            <Link className="row" href={ticketPath(ticket.id)}>
              <span className="row__badges">
                {ticket.view === "handler" && <PriorityBadge priority={ticket.result?.priority} />}
                <StatusBadge status={ticket.status} />
              </span>
              <span className="row__text">
                {(ticket.view === "handler" && ticket.result?.summary) || preview(ticket.text)}
              </span>
              <span className="meta">
                #{ticket.id} · {timeLabel(ticket.createdAt)} · {people(ticket)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function PriorityBadge({ priority }: { priority?: Priority }) {
  return (
    <span className="badge" data-priority={priority}>
      {priority ? priorityLabel(priority) : "Not sorted"}
    </span>
  );
}

function people(ticket: SavedTicket): string {
  if (ticket.view === "sender") return "Your own ticket";
  const role = ticket.responsible ? responsibleLabel(ticket.responsible) : "nobody yet";
  return `${ticket.createdBy} · For: ${role}`;
}
