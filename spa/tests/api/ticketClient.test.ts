import { describe, expect, it, vi } from "vitest";
import { TicketApiError, createTicketClient } from "../../src/api/ticketClient";

const wireResponse = {
  ticket_priority: "high",
  ticket_summary: "Water leak in the car park.",
  ticket_responsible: "chair_person",
  ticket_sentiment: "low",
  ticket_card_type: "complaint",
  ticket_reply: "I am sorry to hear about this experience.",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("ticket client", () => {
  it("posts the text as JSON to /ticket", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(wireResponse));

    await createTicketClient({ fetchFn }).classify("Water in the car park");

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("/ticket");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ text: "Water in the car park" });
  });

  it("uses the base URL when one is given", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(wireResponse));

    await createTicketClient({ baseUrl: "http://api.test", fetchFn }).classify("Hi");

    expect(fetchFn.mock.calls[0][0]).toBe("http://api.test/ticket");
  });

  it("maps the wire format to a clean result", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(wireResponse));

    const result = await createTicketClient({ fetchFn }).classify("Hi");

    expect(result).toEqual({
      priority: "high",
      summary: "Water leak in the car park.",
      responsible: "chair_person",
      sentiment: "low",
      cardType: "complaint",
      reply: "I am sorry to hear about this experience.",
    });
  });

  it.each([
    [401, "logged_out"],
    [403, "not_allowed"],
    [404, "not_found"],
    [422, "invalid"],
    [502, "unavailable"],
    [500, "unknown"],
  ])("maps HTTP %i to the error kind %s", async (status, kind) => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ detail: "x" }, status));

    const error = await createTicketClient({ fetchFn })
      .classify("Hi")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TicketApiError);
    expect((error as TicketApiError).kind).toBe(kind);
    expect((error as TicketApiError).status).toBe(status);
  });

  it.each([
    ["the daily limit of the API", jsonResponse({ code: "daily_limit" }, 429), "daily_limit"],
    ["the HTML page of nginx", new Response("<html></html>", { status: 429 }), "too_fast"],
  ])("maps HTTP 429 from %s", async (_from, response, kind) => {
    const fetchFn = vi.fn().mockResolvedValue(response);

    const error = await createTicketClient({ fetchFn })
      .classify("Hi")
      .catch((e: unknown) => e);

    expect((error as TicketApiError).kind).toBe(kind);
  });

  it("reports a network error when fetch fails", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await createTicketClient({ fetchFn })
      .classify("Hi")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TicketApiError);
    expect((error as TicketApiError).kind).toBe("network");
  });

  it("rejects a card type that is not on the menu", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({ ...wireResponse, ticket_card_type: "banner" }));

    const error = await createTicketClient({ fetchFn })
      .classify("Hi")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TicketApiError);
    expect((error as TicketApiError).kind).toBe("unknown");
  });

  it("rejects a response without a card type", async () => {
    const { ticket_card_type: _removed, ...withoutCardType } = wireResponse;
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(withoutCardType));

    const error = await createTicketClient({ fetchFn })
      .classify("Hi")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TicketApiError);
    expect((error as TicketApiError).kind).toBe("unknown");
  });

  it("rejects a 200 response with an unexpected shape", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ hello: "world" }));

    const error = await createTicketClient({ fetchFn })
      .classify("Hi")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TicketApiError);
    expect((error as TicketApiError).kind).toBe("unknown");
  });
});

describe("saved tickets", () => {
  const ticket = {
    id: 7,
    status: "under_review",
    text: "Water!",
    created_by: "ben@example.com",
    mine: false,
    can_change_status: true,
    created_at: "2026-12-26T10:00:00Z",
    updated_at: "2026-12-26T11:00:00Z",
    classification: wireResponse,
  };
  const message = {
    author: null,
    author_role: "secretary",
    as_admin: true,
    mine: false,
    text: "Which floor?",
    created_at: "2026-12-26T11:00:00Z",
  };
  const detail = { ticket, messages: [message] };

  it("lists the tickets", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse([ticket]));

    const [first] = await createTicketClient({ fetchFn }).list();

    expect(fetchFn.mock.calls[0][0]).toBe("/tickets");
    expect(first).toMatchObject({
      id: 7,
      status: "under_review",
      createdBy: "ben@example.com",
      canChangeStatus: true,
      createdAt: "2026-12-26T10:00:00Z",
      updatedAt: "2026-12-26T11:00:00Z",
      result: { summary: "Water leak in the car park." },
    });
  });

  it("allows nothing extra when an older API does not send the new fields", async () => {
    const { can_change_status: _can, ...oldTicket } = ticket;
    const { as_admin: _admin, ...oldMessage } = message;
    const body = { ticket: oldTicket, messages: [oldMessage] };
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(body));

    const result = await createTicketClient({ fetchFn }).open(7);

    expect(result.ticket.canChangeStatus).toBe(false);
    expect(result.messages[0].asAdmin).toBe(false);
  });

  it.each([
    ["open", "/tickets/7", "GET", undefined],
    ["setStatus", "/tickets/7/status", "PUT", { status: "closed" }],
    ["reply", "/tickets/7/messages", "POST", { text: "Hi" }],
  ] as const)("%s calls %s", async (name, url, method, body) => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(detail));
    const client = createTicketClient({ fetchFn });

    const result = await {
      open: () => client.open(7),
      setStatus: () => client.setStatus(7, "closed"),
      reply: () => client.reply(7, "Hi"),
    }[name]();

    const [calledUrl, init] = fetchFn.mock.calls[0];
    expect([calledUrl, init.method]).toEqual([url, method]);
    expect(init.body && JSON.parse(init.body)).toEqual(body);
    expect(result.messages).toEqual([
      {
        author: null,
        authorRole: "secretary",
        asAdmin: true,
        mine: false,
        text: "Which floor?",
        createdAt: "2026-12-26T11:00:00Z",
      },
    ]);
  });

  it.each([
    { ticket: { ...ticket, status: "done" }, messages: [] },
    { ticket, messages: [{ ...message, author_role: "king" }] },
    { ticket },
    null,
  ])("rejects an unexpected shape %#", async (body) => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(body));

    await expect(createTicketClient({ fetchFn }).open(7)).rejects.toMatchObject({
      kind: "unknown",
    });
  });
});

describe("members", () => {
  const wire = { email: "sam@example.com", role: "secretary", is_admin: false };

  it.each([
    ["listMembers", "/members", "GET", undefined],
    ["saveMember", "/members", "PUT", { email: "sam@example.com", role: "secretary" }],
    ["removeMember", "/members/remove", "POST", { email: "eve@example.com" }],
  ] as const)("%s calls %s", async (name, url, method, body) => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse([wire]));
    const client = createTicketClient({ fetchFn });

    const members = await {
      listMembers: () => client.listMembers(),
      saveMember: () => client.saveMember("sam@example.com", "secretary"),
      removeMember: () => client.removeMember("eve@example.com"),
    }[name]();

    const [calledUrl, init] = fetchFn.mock.calls[0];
    expect([calledUrl, init.method]).toEqual([url, method]);
    expect(init.body && JSON.parse(init.body)).toEqual(body);
    expect(members).toEqual([{ email: "sam@example.com", role: "secretary", isAdmin: false }]);
  });

  it.each([null, [{ ...wire, role: "committee" }], [{ email: "x", role: "secretary" }]])(
    "rejects an unexpected shape %#",
    async (body) => {
      const fetchFn = vi.fn().mockResolvedValue(jsonResponse(body));

      await expect(createTicketClient({ fetchFn }).listMembers()).rejects.toMatchObject({
        kind: "unknown",
      });
    },
  );
});
