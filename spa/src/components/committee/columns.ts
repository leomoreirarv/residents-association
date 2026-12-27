import type { SortKey } from "../../lib/ticketFilters";

interface Column {
  key: SortKey;
  label: string;
  /** For "Sort by": how the ascending and the descending order are called. */
  orders: [string, string];
}

const TEXT: Column["orders"] = ["A to Z", "Z to A"];
const TIME: Column["orders"] = ["oldest first", "newest first"];

const COLUMNS: Column[] = [
  { key: "id", label: "No.", orders: ["lowest first", "highest first"] },
  { key: "summary", label: "Summary", orders: TEXT },
  { key: "type", label: "Type", orders: TEXT },
  { key: "priority", label: "Priority", orders: ["low first", "high first"] },
  { key: "status", label: "Status", orders: ["new first", "closed first"] },
  { key: "responsible", label: "Responsible", orders: TEXT },
  { key: "resident", label: "Resident", orders: TEXT },
  { key: "received", label: "Received", orders: TIME },
  { key: "changed", label: "Last change", orders: TIME },
];

/** For a committee member, every ticket has the same responsible role. */
export function columnsFor(isAdmin: boolean): Column[] {
  return COLUMNS.filter((column) => isAdmin || column.key !== "responsible");
}
