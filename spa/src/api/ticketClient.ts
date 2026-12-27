import { ROLES, toUser } from "../lib/roles";
import { STATUS_CHOICES } from "../lib/status";
import type {
  CardType,
  Message,
  Priority,
  Responsible,
  Role,
  SavedTicket,
  Sentiment,
  TicketDetail,
  TicketResult,
  TicketStatus,
  User,
} from "../types";

export type ErrorKind =
  | "invalid"
  | "unavailable"
  | "logged_out"
  | "too_fast"
  | "daily_limit"
  | "not_allowed"
  | "not_found"
  | "network"
  | "unknown";

/** The API rejects longer tickets and replies. Keep it equal to the limits in the API. */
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

/** Port: the saved tickets. Every method can throw TicketApiError. */
export interface SavedTicketsClient {
  /** The API decides which tickets this person may see. Newest first. */
  list(): Promise<SavedTicket[]>;
  open(id: number): Promise<TicketDetail>;
  /** Only when canChangeStatus is true. */
  setStatus(id: number, status: TicketStatus): Promise<TicketDetail>;
  reply(id: number, text: string): Promise<TicketDetail>;
}

/** Port: the admin area. Every method returns the new list, and can throw TicketApiError. */
export interface MembersClient {
  listMembers(): Promise<User[]>;
  /** Adds the person, or changes the role of somebody on the list. */
  saveMember(email: string, role: Role): Promise<User[]>;
  removeMember(email: string): Promise<User[]>;
}

export type ApiClient = TicketClient & SavedTicketsClient & MembersClient;

interface Options {
  baseUrl?: string;
  fetchFn?: typeof fetch;
}

const PRIORITIES: Priority[] = ["high", "medium", "low"];
const RESPONSIBLES: Responsible[] = ["chair_person", "treasurer", "secretary"];
const SENTIMENTS: Sentiment[] = ["low", "normal", "high"];
const CARD_TYPES: CardType[] = ["urgent", "question", "complaint", "general"];
const STATUSES: TicketStatus[] = ["new", ...STATUS_CHOICES];

function kindForStatus(status: number): ErrorKind {
  if (status === 401) return "logged_out";
  if (status === 403) return "not_allowed";
  if (status === 404) return "not_found";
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

function unexpectedResponse(): TicketApiError {
  return new TicketApiError("unknown", "The API returned an unexpected response.");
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
    throw unexpectedResponse();
  }
  return { priority, summary, responsible, sentiment, cardType, reply };
}

function toSavedTicket(body: unknown): SavedTicket {
  const data = (body ?? {}) as Record<string, unknown>;
  const { id, text, mine, created_by: createdBy, created_at: createdAt } = data;
  const updatedAt = data.updated_at;
  const status = oneOf(data.status, STATUSES);
  if (
    typeof id !== "number" ||
    typeof text !== "string" ||
    typeof mine !== "boolean" ||
    typeof createdBy !== "string" ||
    typeof createdAt !== "string" ||
    typeof updatedAt !== "string" ||
    !status
  ) {
    throw unexpectedResponse();
  }
  const result = toResult(data.classification);
  const canChangeStatus = data.can_change_status === true;
  return { id, status, text, createdBy, mine, canChangeStatus, createdAt, updatedAt, result };
}

function toMessage(body: unknown): Message {
  const data = (body ?? {}) as Record<string, unknown>;
  const { author, text, mine, created_at: createdAt } = data;
  const authorRole = oneOf(data.author_role, ROLES);
  if (
    (author !== null && typeof author !== "string") ||
    typeof text !== "string" ||
    typeof mine !== "boolean" ||
    typeof createdAt !== "string" ||
    !authorRole
  ) {
    throw unexpectedResponse();
  }
  const asAdmin = data.as_admin === true;
  return { author, authorRole, asAdmin, mine, text, createdAt };
}

function toDetail(body: unknown): TicketDetail {
  const { ticket, messages } = (body ?? {}) as Record<string, unknown>;
  if (!Array.isArray(messages)) throw unexpectedResponse();
  return { ticket: toSavedTicket(ticket), messages: messages.map(toMessage) };
}

function toMembers(body: unknown): User[] {
  if (!Array.isArray(body)) throw unexpectedResponse();
  return body.map((item) => {
    const user = toUser(item);
    if (!user) throw unexpectedResponse();
    return user;
  });
}

export function createTicketClient({ baseUrl = "", fetchFn }: Options = {}): ApiClient {
  const doFetch: typeof fetch = fetchFn ?? ((input, init) => fetch(input, init));

  async function request(path: string, method = "GET", body?: object): Promise<unknown> {
    let response: Response;
    try {
      response = await doFetch(`${baseUrl}${path}`, {
        method,
        ...(body && {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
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
    return response.json().catch(() => null);
  }

  return {
    async classify(text) {
      return toResult(await request("/ticket", "POST", { text }));
    },

    async list() {
      const body = await request("/tickets");
      if (!Array.isArray(body)) throw unexpectedResponse();
      return body.map(toSavedTicket);
    },

    async open(id) {
      return toDetail(await request(`/tickets/${id}`));
    },

    async setStatus(id, status) {
      return toDetail(await request(`/tickets/${id}/status`, "PUT", { status }));
    },

    async reply(id, text) {
      return toDetail(await request(`/tickets/${id}/messages`, "POST", { text }));
    },

    async listMembers() {
      return toMembers(await request("/members"));
    },

    async saveMember(email, role) {
      return toMembers(await request("/members", "PUT", { email, role }));
    },

    async removeMember(email) {
      return toMembers(await request("/members/remove", "POST", { email }));
    },
  };
}
