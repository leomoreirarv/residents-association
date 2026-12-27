import type { SavedTicketsClient } from "../../api/ticketClient";
import { useTickets } from "../../hooks/useTickets";
import { roleLabel } from "../../lib/labels";
import { replaceQuery } from "../../lib/router";
import {
  PAGE_SIZE,
  readFilters,
  selectTickets,
  startsDescending,
  writeFilters,
  type Filters,
  type SortKey,
} from "../../lib/ticketFilters";
import type { HandlerTicket, User } from "../../types";
import ActionButton from "../ActionButton";
import LoadError from "../LoadError";
import PageTitle from "../PageTitle";
import StatusLine from "../StatusLine";
import StatusCounts from "./StatusCounts";
import TicketFilters from "./TicketFilters";
import TicketTable from "./TicketTable";
import "./committee.css";

interface Props {
  client: SavedTicketsClient;
  user: User;
  /** The part of the address after "?". It holds the filters. */
  query: string;
  /** Lives in App, so it is still there after a look at a ticket. Never in the address. */
  search: string;
  onSearch: (text: string) => void;
  /** What happened before the list opened: "Ticket #38 sent to the Treasurer.". */
  notice?: string;
  onSessionEnded: () => void;
}

/** The tickets this person works on. The API sends all of them, and the page filters. */
export default function CommitteeTicketsPage({ client, user, notice, onSessionEnded, ...rest }: Props) {
  const { tickets, error, load } = useTickets(client, onSessionEnded);

  return (
    <div className="page">
      <StatusLine success text={notice} />
      <PageTitle title={user.isAdmin ? "All tickets" : `Tickets for the ${roleLabel(user.role)}`} />
      <StatusLine text={!tickets && !error && "Loading tickets"} />
      {error && <LoadError message={error} onRetry={load} />}
      {tickets && (
        <TicketList
          {...rest}
          isAdmin={user.isAdmin}
          // Without their own tickets for another role. Those are under "My own tickets".
          tickets={tickets.filter((ticket) => ticket.view === "handler")}
        />
      )}
    </div>
  );
}

interface ListProps extends Pick<Props, "query" | "search" | "onSearch"> {
  tickets: HandlerTicket[];
  isAdmin: boolean;
}

function TicketList({ tickets, isAdmin, query, search, onSearch }: ListProps) {
  const filters = readFilters(query, isAdmin);
  const found = selectTickets(tickets, filters, search);
  const lastPage = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  // The address can ask for a page that is gone, because the search or the tickets changed.
  const page = Math.min(filters.page, lastPage);
  const start = (page - 1) * PAGE_SIZE;
  const shown = found.slice(start, start + PAGE_SIZE);

  /** Every change starts again on the first page, unless it is a new page. */
  function change(values: Partial<Filters>): void {
    replaceQuery(writeFilters({ ...filters, page: 1, ...values }));
  }

  function searchFor(text: string): void {
    onSearch(text);
    if (filters.page > 1) change({});
  }

  function sortBy(sort: SortKey): void {
    const descending = sort === filters.sort ? !filters.descending : startsDescending(sort);
    change({ sort, descending });
  }

  return (
    <>
      <StatusCounts
        tickets={tickets}
        isAdmin={isAdmin}
        chosen={filters.status}
        onChoose={(status) => change({ status })}
      />
      <TicketFilters
        filters={filters}
        search={search}
        isAdmin={isAdmin}
        onChange={change}
        onSearch={searchFor}
      />
      {shown.length > 0 ? (
        <TicketTable tickets={shown} filters={filters} isAdmin={isAdmin} onSort={sortBy} />
      ) : (
        <p className="panel">
          {tickets.length > 0
            ? "No tickets match these filters. Clear the filters or choose another status."
            : "There are no tickets here yet."}
        </p>
      )}
      <div className="paging">
        <StatusLine
          text={
            shown.length > 0
              ? `${start + 1} to ${start + shown.length} of ${found.length}`
              : "0 tickets"
          }
        />
        <nav className="paging__buttons" aria-label="Table pages">
          <ActionButton off={page === 1} onClick={() => change({ page: page - 1 })}>
            Previous
          </ActionButton>
          <ActionButton off={page === lastPage} onClick={() => change({ page: page + 1 })}>
            Next
          </ActionButton>
        </nav>
      </div>
    </>
  );
}
