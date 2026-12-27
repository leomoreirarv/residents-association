import {
  cardTypeLabel,
  preview,
  priorityLabel,
  responsibleLabel,
  timeLabel,
} from "../../lib/labels";
import { ticketPath } from "../../lib/router";
import { titleOf, type Filters, type SortKey } from "../../lib/ticketFilters";
import type { HandlerTicket } from "../../types";
import Link from "../Link";
import StatusBadge from "../tickets/StatusBadge";
import { columnsFor } from "./columns";
import "../table.css";
import "./committee.css";

interface Props {
  tickets: HandlerTicket[];
  filters: Filters;
  isAdmin: boolean;
  onSort: (column: SortKey) => void;
}

/**
 * One table for every screen. On a small screen, CSS turns each row into a block. Some browsers
 * then forget that it is a table, so the elements say it again with a role.
 */
export default function TicketTable({ tickets, filters, isAdmin, onSort }: Props) {
  return (
    <div className="table-box">
      <table className="table" role="table">
        <caption className="hidden-text">Tickets</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columnsFor(isAdmin).map(({ key, label }) => {
              const order = filters.descending ? "descending" : "ascending";
              const sorted = key === filters.sort;
              return (
                <th
                  key={key}
                  className="table__sort"
                  scope="col"
                  role="columnheader"
                  aria-sort={sorted ? order : undefined}
                >
                  <button type="button" onClick={() => onSort(key)}>
                    {label}{" "}
                    {sorted && <span aria-hidden="true">{filters.descending ? "▼" : "▲"}</span>}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {tickets.map((ticket) => (
            <Row key={ticket.id} ticket={ticket} isAdmin={isAdmin} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ ticket, isAdmin }: { ticket: HandlerTicket; isAdmin: boolean }) {
  const { id, result, responsible } = ticket;

  return (
    <tr role="row">
      <td role="cell">
        <Small>No. </Small>
        {id}
      </td>
      <td role="cell" className="table__summary">
        <Link href={ticketPath(id)}>{preview(titleOf(ticket))}</Link>
      </td>
      <td role="cell">
        {result ? cardTypeLabel(result.cardType) : <NotSorted label="Type" />}
      </td>
      <td role="cell">
        {result ? (
          <span className="priority" data-priority={result.priority}>
            <span className="priority__square" aria-hidden="true"></span>
            {priorityLabel(result.priority)}
            <Small> priority</Small>
          </span>
        ) : (
          <NotSorted label="Priority" />
        )}
      </td>
      <td role="cell">
        <StatusBadge status={ticket.status} />
      </td>
      {isAdmin && (
        <td role="cell">
          {responsible ? (
            <>
              <Small>For: </Small>
              {responsibleLabel(responsible)}
            </>
          ) : (
            <NotSorted label="Responsible" />
          )}
        </td>
      )}
      <td role="cell" className="table__resident">
        {ticket.createdBy}
      </td>
      <td role="cell">
        <Small>Received </Small>
        <time dateTime={ticket.createdAt}>{timeLabel(ticket.createdAt)}</time>
      </td>
      <td role="cell">
        <Small>Last change </Small>
        <time dateTime={ticket.updatedAt}>{timeLabel(ticket.updatedAt)}</time>
      </td>
    </tr>
  );
}

/** Words that only show on a small screen, where the table has no headings. */
function Small({ children }: { children: string }) {
  return <span className="table__small">{children}</span>;
}

function NotSorted({ label }: { label: string }) {
  return (
    <>
      <Small>{`${label}: `}</Small>
      Not sorted
    </>
  );
}
