import type { TicketStatus } from "../types";

/** The statuses the committee can pick. "new" is missing, because only the app sets it. */
export const STATUS_CHOICES: TicketStatus[] = [
  "under_review",
  "acting",
  "postponed",
  "rejected",
  "closed",
];

/** A postponed ticket still needs work later, so it is not finished. */
export function isFinished(status: TicketStatus): boolean {
  return status === "rejected" || status === "closed";
}
