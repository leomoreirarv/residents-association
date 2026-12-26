import { vi } from "vitest";
import type { SavedTicketsClient, TicketClient } from "../src/api/ticketClient";
import type { SavedTicket } from "../src/types";

type Client = TicketClient & SavedTicketsClient;

export function fakeClient(overrides: Partial<Client> = {}): Client {
  return {
    classify: vi.fn(),
    list: vi.fn().mockResolvedValue([]),
    open: vi.fn(),
    setStatus: vi.fn(),
    reply: vi.fn(),
    ...overrides,
  };
}

export function savedTicket(overrides: Partial<SavedTicket> = {}): SavedTicket {
  return {
    id: 1,
    status: "new",
    text: "Water everywhere!",
    createdBy: "ben@example.com",
    mine: false,
    createdAt: "2026-12-26T10:00:00Z",
    updatedAt: "2026-12-26T10:00:00Z",
    result: {
      priority: "high",
      summary: "Water leak.",
      responsible: "chair_person",
      sentiment: "low",
      cardType: "urgent",
      reply: "Thank you for telling us.",
    },
    ...overrides,
  };
}
