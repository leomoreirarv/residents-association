import { CARD_TYPES, PRIORITIES, SENTIMENTS, STATUSES } from "../lib/labels";
import { RESPONSIBLES, ROLES, toUser } from "../lib/roles";
import type {
  HandlerChange,
  HandlerMessage,
  HandlerTicket,
  Receipt,
  Role,
  SavedTicket,
  SenderAuthor,
  SenderDetail,
  SenderTicket,
  TicketChange,
  TicketDetail,
  TicketResult,
  User,
} from "../types";

export type ErrorKind =
  | "invalid"
  | "logged_out"
  | "too_fast"
  | "daily_limit"
  | "not_allowed"
  | "not_found"
  | "conflict"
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

/** Port: the tickets. Every method can throw TicketApiError. */
export interface SavedTicketsClient {
  submit(text: string): Promise<Receipt>;
  /** The API decides which tickets this person may see. Newest first. */
  list(): Promise<SavedTicket[]>;
  open(id: number): Promise<TicketDetail>;
  /** Saves everything or nothing. null when this person cannot see the ticket any more. */
  change(id: number, values: TicketChange): Promise<TicketDetail | null>;
  reply(id: number, text: string): Promise<TicketDetail>;
}

/** Port: the admin area. Every method returns the new list, and can throw TicketApiError. */
export interface MembersClient {
  listMembers(): Promise<User[]>;
  /** "conflict" when the address is already on the list. Then nothing changes. */
  addMember(email: string, role: Role): Promise<User[]>;
  /** "not_found" when somebody has removed the person in the meantime. */
  changeRole(email: string, role: Role): Promise<User[]>;
  removeMember(email: string): Promise<User[]>;
}

export type ApiClient = SavedTicketsClient & MembersClient;

interface Options {
  baseUrl?: string;
  fetchFn?: typeof fetch;
}

const SENDER_AUTHORS: SenderAuthor[] = ["you", "committee"];

function kindForStatus(status: number): ErrorKind {
  if (status === 401) return "logged_out";
  if (status === 403) return "not_allowed";
  if (status === 404) return "not_found";
  if (status === 409) return "conflict";
  if (status === 422) return "invalid";
  return "unknown";
}

/** nginx sends 429 for too many tickets a minute, the API sends it for the daily limit. */
async function kindFor(response: Response): Promise<ErrorKind> {
  if (response.status !== 429) return kindForStatus(response.status);
  const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
  return body?.code === "daily_limit" ? "daily_limit" : "too_fast";
}

function unexpectedResponse(): TicketApiError {
  return new TicketApiError("unknown", "The API returned an unexpected response.");
}

type Wire = Record<string, unknown>;

/** Any body as an object, so that a wrong shape gives missing fields and not a crash. */
const toWire = (body: unknown): Wire => (body ?? {}) as Wire;

function text(value: unknown): string {
  if (typeof value !== "string") throw unexpectedResponse();
  return value;
}

function known<T extends string>(value: unknown, allowed: T[]): T {
  const found = allowed.find((item) => item === value);
  if (!found) throw unexpectedResponse();
  return found;
}

function list<T>(value: unknown, toItem: (item: Wire) => T): T[] {
  if (!Array.isArray(value)) throw unexpectedResponse();
  return value.map((item) => toItem(toWire(item)));
}

function toReceipt(body: unknown): Receipt {
  const { id, message } = toWire(body);
  if (typeof id !== "number") throw unexpectedResponse();
  return { id, message: text(message) };
}

function toResult(body: unknown): TicketResult | null {
  if (body === null) return null;
  const data = toWire(body);
  return {
    priority: known(data.priority, PRIORITIES),
    summary: text(data.summary),
    sentiment: known(data.sentiment, SENTIMENTS),
    cardType: known(data.card_type, CARD_TYPES),
  };
}

function toSenderTicket(data: Wire): SenderTicket {
  if (typeof data.id !== "number") throw unexpectedResponse();
  return {
    view: "sender",
    id: data.id,
    status: known(data.status, STATUSES),
    text: text(data.text),
    createdAt: text(data.created_at),
    updatedAt: text(data.updated_at),
  };
}

function toHandlerTicket(data: Wire): HandlerTicket {
  return {
    ...toSenderTicket(data),
    view: "handler",
    createdBy: text(data.created_by),
    mine: data.mine === true,
    canChangeStatus: data.can_change_status === true,
    canForward: data.can_forward === true,
    responsible: data.responsible === null ? null : known(data.responsible, RESPONSIBLES),
    result: toResult(data.classification),
  };
}

function toSavedTicket(data: Wire): SavedTicket {
  const view = known(data.view, ["sender", "handler"]);
  return view === "handler" ? toHandlerTicket(data) : toSenderTicket(data);
}

function toSenderDetail(ticket: SenderTicket, body: Wire): SenderDetail {
  return {
    view: "sender",
    ticket,
    messages: list(body.messages, (item) => ({
      by: known(item.by, SENDER_AUTHORS),
      text: text(item.text),
      createdAt: text(item.created_at),
    })),
    changes: list(body.history, (item) => ({
      by: known(item.by, SENDER_AUTHORS),
      status: known(item.new, STATUSES),
      createdAt: text(item.created_at),
    })),
  };
}

/** Who did it and when. Messages and changes have this in common. */
function toDone(item: Wire): Pick<HandlerMessage, "author" | "mine" | "createdAt"> {
  const author = toWire(item.author);
  return {
    author: {
      email: text(author.email),
      role: known(author.role, ROLES),
      asAdmin: author.as_admin === true,
    },
    mine: item.mine === true,
    createdAt: text(item.created_at),
  };
}

function toHandlerChange(item: Wire): HandlerChange {
  return known(item.kind, ["status", "responsible"]) === "status"
    ? { ...toDone(item), kind: "status", value: known(item.new, STATUSES) }
    : { ...toDone(item), kind: "responsible", value: known(item.new, RESPONSIBLES) };
}

function toDetail(body: unknown): TicketDetail {
  const data = toWire(body);
  const ticket = toSavedTicket(toWire(data.ticket));
  if (ticket.view === "sender") return toSenderDetail(ticket, data);
  return {
    view: "handler",
    ticket,
    messages: list(data.messages, (item) => ({ ...toDone(item), text: text(item.text) })),
    changes: list(data.history, toHandlerChange),
  };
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
    async submit(text) {
      return toReceipt(await request("/ticket", "POST", { text }));
    },

    async list() {
      return list(await request("/tickets"), toSavedTicket);
    },

    async open(id) {
      return toDetail(await request(`/tickets/${id}`));
    },

    async change(id, values) {
      const body = await request(`/tickets/${id}`, "PATCH", values);
      // 204, without a body.
      return body === null ? null : toDetail(body);
    },

    async reply(id, text) {
      return toDetail(await request(`/tickets/${id}/messages`, "POST", { text }));
    },

    async listMembers() {
      return toMembers(await request("/members"));
    },

    async addMember(email, role) {
      return toMembers(await request("/members", "POST", { email, role }));
    },

    async changeRole(email, role) {
      return toMembers(await request("/members", "PUT", { email, role }));
    },

    async removeMember(email) {
      return toMembers(await request("/members/remove", "POST", { email }));
    },
  };
}
