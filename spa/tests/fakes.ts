import { vi } from "vitest";
import type { ApiClient } from "../src/api/ticketClient";
import type { HandlerDetail, HandlerTicket, SenderDetail, SenderTicket } from "../src/types";

export function fakeClient(overrides: Partial<ApiClient> = {}): ApiClient {
  return {
    submit: vi.fn(),
    list: vi.fn().mockResolvedValue([]),
    open: vi.fn(),
    change: vi.fn(),
    reply: vi.fn(),
    listMembers: vi.fn().mockResolvedValue([]),
    addMember: vi.fn(),
    changeRole: vi.fn(),
    removeMember: vi.fn(),
    ...overrides,
  };
}

/** A time on 26 December of this year. From another year, the page shows no hours. */
export const at = (time: string): string => `${new Date().getFullYear()}-12-26T${time}Z`;

const basics = {
  id: 1,
  status: "new",
  text: "Water everywhere!",
  createdAt: at("10:00:00"),
  updatedAt: at("10:00:00"),
} as const;

export function senderTicket(overrides: Partial<SenderTicket> = {}): SenderTicket {
  return { ...basics, view: "sender", ...overrides };
}

export function handlerTicket(overrides: Partial<HandlerTicket> = {}): HandlerTicket {
  return {
    ...basics,
    view: "handler",
    createdBy: "ben@example.com",
    mine: false,
    canChangeStatus: true,
    canForward: true,
    responsible: "chair_person",
    result: { priority: "high", summary: "Water leak.", sentiment: "low", cardType: "urgent" },
    ...overrides,
  };
}

export function senderDetail(overrides: Partial<SenderDetail> = {}): SenderDetail {
  return { view: "sender", ticket: senderTicket(), messages: [], changes: [], ...overrides };
}

export function handlerDetail(
  ticket: Partial<HandlerTicket> = {},
  rest: Partial<Pick<HandlerDetail, "messages" | "changes">> = {},
): HandlerDetail {
  return { view: "handler", ticket: handlerTicket(ticket), messages: [], changes: [], ...rest };
}

/** Opens an address like a typed one: the page starts there, without a visit. */
export function typeAddress(path: string): void {
  window.history.replaceState(null, "", path);
}
