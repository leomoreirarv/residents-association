import { useState } from "react";
import { dateLabel, priorityLabel, responsibleLabel } from "../../lib/labels";
import { isFinished } from "../../lib/status";
import type { Priority, SavedTicket } from "../../types";
import StatusBadge from "./StatusBadge";

interface Props {
  /** Newest first. */
  tickets: SavedTicket[];
  committee: boolean;
  onOpen: (id: number) => void;
}

type Filter = "open" | "finished" | "all";

const FILTERS: Record<Filter, (ticket: SavedTicket) => boolean> = {
  open: (ticket) => !isFinished(ticket.status),
  finished: (ticket) => isFinished(ticket.status),
  all: () => true,
};

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

export default function TicketList({ tickets, committee, onOpen }: Props) {
  // Residents have few tickets, so they see all of them, newest first.
  const [filter, setFilter] = useState<Filter>(committee ? "open" : "all");
  const shown = tickets.filter(FILTERS[filter]);
  // sort is stable: tickets with the same priority stay newest first.
  if (committee) shown.sort((a, b) => RANK[a.result.priority] - RANK[b.result.priority]);

  return (
    <>
      {committee && (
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
      )}

      {shown.length === 0 && (
        <p className="tickets__note">
          {committee
            ? "No tickets here. Choose another option under Show."
            : 'You have no tickets yet. Write one under "New ticket".'}
        </p>
      )}

      <ul className="tickets__list">
        {shown.map((ticket) => (
          <li key={ticket.id}>
            <button type="button" className="row" onClick={() => onOpen(ticket.id)}>
              <span className="row__badges">
                <span className="badge" data-priority={ticket.result.priority}>
                  {priorityLabel(ticket.result.priority)}
                </span>
                <StatusBadge status={ticket.status} />
              </span>
              <span className="row__summary">{ticket.result.summary}</span>
              <span className="row__meta">
                #{ticket.id} · {dateLabel(ticket.createdAt)}
                {committee && ` · ${ticket.createdBy}`} · For:{" "}
                {responsibleLabel(ticket.result.responsible)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
