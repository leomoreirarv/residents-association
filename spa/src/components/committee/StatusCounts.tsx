import { STATUSES, statusLabel } from "../../lib/labels";
import { hasStatus, type StatusFilter } from "../../lib/ticketFilters";
import type { HandlerTicket } from "../../types";

interface Props {
  tickets: HandlerTicket[];
  isAdmin: boolean;
  chosen: StatusFilter;
  onChoose: (status: StatusFilter) => void;
}

/** One button for each status, with its number of tickets. The other filters do not change it. */
export default function StatusCounts({ tickets, isAdmin, chosen, onChoose }: Props) {
  const statuses = STATUSES.map((status): [StatusFilter, string] => [status, statusLabel(status)]);
  const all: [StatusFilter, string][] = [["open", "All open"]];
  if (isAdmin) all.push(["unsorted", "Not sorted"]);

  return (
    <div className="counts" role="group" aria-label="Status">
      {[...all, ...statuses].map(([status, label]) => (
        <button
          key={status}
          type="button"
          className="counts__button"
          aria-pressed={status === chosen}
          onClick={() => onChoose(status)}
        >
          <span className="counts__number">
            {tickets.filter((ticket) => hasStatus(ticket, status)).length}
          </span>{" "}
          {label}
        </button>
      ))}
    </div>
  );
}
