import { TicketApiError, type ErrorKind } from "../api/ticketClient";

export const INVALID_ADDRESS = "This is not a valid email address. Check it and try again.";
const GENERIC = "Something went wrong. Please try again.";

/** For the saved tickets and the people. */
const MESSAGES: Record<ErrorKind, string> = {
  invalid: "This was not accepted. Check the text and try again.",
  logged_out: "You were logged out. Please try again.",
  too_fast: "Too many requests. Please wait a minute and try again.",
  daily_limit: GENERIC,
  not_allowed: "Your account cannot do this.",
  not_found: "This ticket does not exist, or you cannot see it any more.",
  conflict: "This address is already on the list. Change the role below.",
  network: "Cannot reach the server. Check your connection and try again.",
  unknown: GENERIC,
};

export function ticketErrorMessage(error: unknown): string {
  return MESSAGES[error instanceof TicketApiError ? error.kind : "unknown"];
}

/** For a new ticket. When the answer got lost, the ticket can be saved already. */
const SEND_MESSAGES: Partial<Record<ErrorKind, string>> = {
  logged_out: "Your ticket was not sent, because you were logged out. Please send it again.",
  too_fast: "You are sending tickets too fast. Please wait a minute and try again.",
  daily_limit: "You cannot send more tickets today. Please try again tomorrow.",
  network:
    "Cannot reach the server. Check your connection, then look at your tickets before you send it again.",
  unknown: "Something went wrong. Look at your tickets before you send it again.",
};

export function sendErrorMessage(error: unknown): string {
  const kind = error instanceof TicketApiError ? error.kind : "unknown";
  return SEND_MESSAGES[kind] ?? MESSAGES[kind];
}

/** For adding a person. Only the address can be wrong there. */
export function addPersonErrorMessage(error: unknown): string {
  const invalid = error instanceof TicketApiError && error.kind === "invalid";
  return invalid ? INVALID_ADDRESS : ticketErrorMessage(error);
}

export function isNotFound(error: unknown): boolean {
  return error instanceof TicketApiError && error.kind === "not_found";
}

export function isConflict(error: unknown): boolean {
  return error instanceof TicketApiError && error.kind === "conflict";
}

export function isLoggedOut(error: unknown): boolean {
  return error instanceof TicketApiError && error.kind === "logged_out";
}
