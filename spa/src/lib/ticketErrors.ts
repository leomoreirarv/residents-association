import { TicketApiError, type ErrorKind } from "../api/ticketClient";

const GENERIC = "Something went wrong. Please try again.";

/** For the saved tickets and the members. The chat has its own texts, because it talks about sending. */
const MESSAGES: Record<ErrorKind, string> = {
  invalid: "This was not accepted. Check the text and try again.",
  unavailable: GENERIC,
  logged_out: "You were logged out. Please try again.",
  too_fast: "Too many requests. Please wait a minute and try again.",
  daily_limit: GENERIC,
  not_allowed: "Your account cannot do this.",
  not_found: "This ticket does not exist.",
  network: "Cannot reach the server. Check your connection and try again.",
  unknown: GENERIC,
};

export function ticketErrorMessage(error: unknown): string {
  return MESSAGES[error instanceof TicketApiError ? error.kind : "unknown"];
}

export function isLoggedOut(error: unknown): boolean {
  return error instanceof TicketApiError && error.kind === "logged_out";
}
