import type { CardType, HandlerTicket, Priority, Responsible, TicketStatus } from "../types";
import {
  CARD_TYPES,
  PRIORITIES,
  STATUSES,
  cardTypeLabel,
  responsibleLabel,
} from "./labels";
import { RESPONSIBLES } from "./roles";
import { isFinished } from "./status";

export const PAGE_SIZE = 12;

export type StatusFilter = "open" | "unsorted" | TicketStatus;
export type SortKey =
  | "id"
  | "summary"
  | "type"
  | "priority"
  | "status"
  | "responsible"
  | "resident"
  | "received"
  | "changed";

/** Which tickets the table shows, and how. All of it is in the address, see readFilters. */
export interface Filters {
  status: StatusFilter;
  /** "" means any. The same for the next three. */
  priority: Priority | "";
  type: CardType | "";
  responsible: Responsible | "";
  /** The last so many days. */
  received: "7" | "30" | "";
  sort: SortKey;
  descending: boolean;
  /** Starts at 1. */
  page: number;
}

export const NO_FILTERS = { priority: "", type: "", responsible: "", received: "" } as const;

/** How the tickets are compared. A value that is missing counts as the lowest. */
const SORT_VALUES: Record<SortKey, (ticket: HandlerTicket) => string | number> = {
  id: (ticket) => ticket.id,
  summary: titleOf,
  type: ({ result }) => (result ? cardTypeLabel(result.cardType) : ""),
  priority: ({ result }) => (result ? { high: 3, medium: 2, low: 1 }[result.priority] : 0),
  status: ({ status }) => STATUSES.indexOf(status),
  responsible: ({ responsible }) => (responsible ? responsibleLabel(responsible) : ""),
  resident: (ticket) => ticket.createdBy,
  received: (ticket) => Date.parse(ticket.createdAt),
  changed: (ticket) => Date.parse(ticket.updatedAt),
};

/** The first click on these shows the newest, or the most important, at the top. */
export const startsDescending = (sort: SortKey): boolean =>
  ["id", "priority", "received", "changed"].includes(sort);

/**
 * Reads the filters from the part of the address after "?". Values we do not know are ignored.
 * The search text is never in the address, because it can hold the name of a person.
 */
export function readFilters(query: string, isAdmin: boolean): Filters {
  const values = new URLSearchParams(query);

  function pick<T extends string, D>(name: string, allowed: readonly T[], otherwise: D): T | D {
    return allowed.find((item) => item === values.get(name)) ?? otherwise;
  }

  const sortKeys = (Object.keys(SORT_VALUES) as SortKey[]).filter(
    (key) => isAdmin || key !== "responsible",
  );
  const statuses: StatusFilter[] = isAdmin ? ["unsorted", ...STATUSES] : STATUSES;
  const sort = pick("sort", sortKeys, "received");
  return {
    status: pick("status", statuses, "open"),
    priority: pick("priority", PRIORITIES, ""),
    type: pick("type", CARD_TYPES, ""),
    responsible: isAdmin ? pick("responsible", RESPONSIBLES, "") : "",
    received: pick("received", ["7", "30"], ""),
    sort,
    descending: pick("order", ["asc", "desc"], startsDescending(sort) ? "desc" : "asc") === "desc",
    page: Math.max(1, Math.floor(Number(values.get("page"))) || 1),
  };
}

/** The opposite of readFilters. Leaves out what is normal, so the address stays short. */
export function writeFilters({ status, sort, descending, page, ...rest }: Filters): string {
  const values = new URLSearchParams();
  if (status !== "open") values.set("status", status);
  for (const [name, value] of Object.entries(rest)) if (value) values.set(name, value);
  if (sort !== "received") values.set("sort", sort);
  if (descending !== startsDescending(sort)) values.set("order", descending ? "desc" : "asc");
  if (page > 1) values.set("page", String(page));
  const query = values.toString();
  return query && `?${query}`;
}

/** The summary, or the start of the ticket when the AI has not sorted it. */
export function titleOf({ result, text }: HandlerTicket): string {
  return result?.summary ?? text;
}

export function hasStatus({ status, responsible }: HandlerTicket, filter: StatusFilter): boolean {
  if (filter === "open") return !isFinished(status);
  // A finished ticket needs no role any more.
  if (filter === "unsorted") return !responsible && !isFinished(status);
  return status === filter;
}

/** "#38" finds only that number. Everything else is looked for in all the texts. */
function matches(ticket: HandlerTicket, search: string): boolean {
  if (/^#\d+$/.test(search)) return search === `#${ticket.id}`;
  const all = `${ticket.id} ${ticket.result?.summary ?? ""} ${ticket.text} ${ticket.createdBy}`;
  return all.toLowerCase().includes(search);
}

const DAY = 24 * 60 * 60 * 1000;
const collator = new Intl.Collator("en");

/** Every ticket that fits, sorted. `tickets` is newest first, and that decides between equals. */
export function selectTickets(
  tickets: HandlerTicket[],
  filters: Filters,
  searchText: string,
  now = Date.now(),
): HandlerTicket[] {
  const { status, priority, type, responsible, received, sort, descending } = filters;
  const search = searchText.trim().toLowerCase();
  const direction = descending ? -1 : 1;

  return tickets
    .filter(
      (ticket) =>
        hasStatus(ticket, status) &&
        (!priority || ticket.result?.priority === priority) &&
        (!type || ticket.result?.cardType === type) &&
        (!responsible || ticket.responsible === responsible) &&
        (!received || now - Date.parse(ticket.createdAt) <= Number(received) * DAY) &&
        (!search || matches(ticket, search)),
    )
    .map((ticket) => ({ ticket, value: SORT_VALUES[sort](ticket) }))
    .sort((a, b) => {
      const order =
        typeof a.value === "string"
          ? collator.compare(a.value, String(b.value))
          : a.value - Number(b.value);
      return order * direction;
    })
    .map(({ ticket }) => ticket);
}
