import type { CardType, Priority, Responsible, Sentiment, TicketResult } from "../types";

export type ErrorKind =
  | "invalid"
  | "unavailable"
  | "logged_out"
  | "too_fast"
  | "daily_limit"
  | "network"
  | "unknown";

/** The API rejects longer tickets. Keep it equal to TICKET_MAX_LENGTH in the API. */
export const TICKET_MAX_LENGTH = 2000;

export class TicketApiError extends Error {
  readonly kind: ErrorKind;
  readonly status?: number;

  constructor(kind: ErrorKind, message: string, status?: number) {
    super(message);
    this.name = "TicketApiError";
    this.kind = kind;
    this.status = status;
  }
}

/** Port: anything that can classify a ticket text. The UI depends only on this. */
export interface TicketClient {
  classify(text: string): Promise<TicketResult>;
}

interface Options {
  baseUrl?: string;
  fetchFn?: typeof fetch;
}

const PRIORITIES: Priority[] = ["high", "medium", "low"];
const RESPONSIBLES: Responsible[] = ["chair_person", "treasurer", "secretary"];
const SENTIMENTS: Sentiment[] = ["low", "normal", "high"];
const CARD_TYPES: CardType[] = ["urgent", "question", "complaint", "general"];

function kindForStatus(status: number): ErrorKind {
  if (status === 401) return "logged_out";
  if (status === 422) return "invalid";
  if (status === 502) return "unavailable";
  return "unknown";
}

/** nginx sends 429 for too many tickets a minute, the API sends it for the daily limit. */
async function kindFor(response: Response): Promise<ErrorKind> {
  if (response.status !== 429) return kindForStatus(response.status);
  const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
  return body?.code === "daily_limit" ? "daily_limit" : "too_fast";
}

function oneOf<T extends string>(value: unknown, allowed: T[]): T | undefined {
  return allowed.find((item) => item === value);
}

/** Maps the wire format of the API to the type the UI uses. */
function toResult(body: unknown): TicketResult {
  const data = (body ?? {}) as Record<string, unknown>;
  const priority = oneOf(data.ticket_priority, PRIORITIES);
  const responsible = oneOf(data.ticket_responsible, RESPONSIBLES);
  const sentiment = oneOf(data.ticket_sentiment, SENTIMENTS);
  const cardType = oneOf(data.ticket_card_type, CARD_TYPES);
  const summary = data.ticket_summary;
  const reply = data.ticket_reply;

  if (
    !priority ||
    !responsible ||
    !sentiment ||
    !cardType ||
    typeof summary !== "string" ||
    typeof reply !== "string"
  ) {
    throw new TicketApiError("unknown", "The API returned an unexpected response.");
  }
  return { priority, summary, responsible, sentiment, cardType, reply };
}

export function createTicketClient({ baseUrl = "", fetchFn }: Options = {}): TicketClient {
  const doFetch: typeof fetch = fetchFn ?? ((input, init) => fetch(input, init));

  return {
    async classify(text: string): Promise<TicketResult> {
      let response: Response;
      try {
        response = await doFetch(`${baseUrl}/ticket`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
      } catch {
        throw new TicketApiError("network", "The API could not be reached.");
      }

      if (!response.ok) {
        throw new TicketApiError(
          await kindFor(response),
          `The API answered with status ${response.status}.`,
          response.status,
        );
      }

      const body: unknown = await response.json().catch(() => null);
      return toResult(body);
    },
  };
}
