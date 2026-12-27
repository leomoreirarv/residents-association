import { describe, expect, it, vi } from "vitest";
import { TicketApiError, createTicketClient } from "../../src/api/ticketClient";

const receipt = { id: 7, message: "Thank you." };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("ticket client", () => {
  it("posts the text as JSON to /ticket", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(receipt));

    await createTicketClient({ fetchFn }).submit("Water in the car park");

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("/ticket");
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body)).toEqual({ text: "Water in the car park" });
  });

  it("uses the base URL when one is given", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(receipt));

    await createTicketClient({ baseUrl: "http://api.test", fetchFn }).submit("Hi");

    expect(fetchFn.mock.calls[0][0]).toBe("http://api.test/ticket");
  });

  it("returns the number and the text of the API", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(receipt));

    expect(await createTicketClient({ fetchFn }).submit("Hi")).toEqual(receipt);
  });

  it.each([
    [401, "logged_out"],
    [403, "not_allowed"],
    [404, "not_found"],
    [409, "conflict"],
    [422, "invalid"],
    [500, "unknown"],
  ])("maps HTTP %i to the error kind %s", async (status, kind) => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ detail: "x" }, status));

    const error = await createTicketClient({ fetchFn })
      .submit("Hi")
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
      .submit("Hi")
      .catch((e: unknown) => e);

    expect((error as TicketApiError).kind).toBe(kind);
  });

  it("reports a network error when fetch fails", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await createTicketClient({ fetchFn })
      .submit("Hi")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TicketApiError);
    expect((error as TicketApiError).kind).toBe("network");
  });

  it("rejects a 200 response with an unexpected shape", async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ hello: "world" }));

    const error = await createTicketClient({ fetchFn })
      .submit("Hi")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TicketApiError);
    expect((error as TicketApiError).kind).toBe("unknown");
  });
});

describe("saved tickets", () => {
  const sender = {
    view: "sender",
    id: 7,
    status: "under_review",
    text: "Water!",
    created_at: "2026-12-26T10:00:00Z",
    updated_at: "2026-12-26T11:00:00Z",
  };
  const handler = {
    ...sender,
    view: "handler",
    created_by: "ben@example.com",
    mine: false,
    can_change_status: true,
    can_forward: true,
    responsible: "treasurer",
    classification: { priority: "high", summary: "Leak.", sentiment: "low", card_type: "urgent" },
  };
  const at = "2026-12-26T11:00:00Z";
  const senderDetail = {
    ticket: sender,
    messages: [{ by: "committee", text: "Which floor?", created_at: at }],
    history: [{ by: "committee", old: "new", new: "under_review", created_at: at }],
  };
  const author = { email: "sam@example.com", role: "secretary", as_admin: true };
  const message = { author, mine: false, text: "Which floor?", created_at: at };
  const change = { author, mine: true, kind: "status", old: "new", new: "acting", created_at: at };
  const forward = { ...change, kind: "responsible", old: "not_sorted", new: "treasurer" };
  const handlerDetail = { ticket: handler, messages: [message], history: [change, forward] };

  const answering = (body: unknown) =>
    createTicketClient({ fetchFn: vi.fn().mockResolvedValue(jsonResponse(body)) });

  it("lists both kinds of tickets", async () => {
    const unsorted = { ...handler, responsible: null, classification: null };

    const tickets = await answering([sender, handler, unsorted]).list();

    expect(tickets[0]).toEqual({
      view: "sender",
      id: 7,
      status: "under_review",
      text: "Water!",
      createdAt: "2026-12-26T10:00:00Z",
      updatedAt: "2026-12-26T11:00:00Z",
    });
    expect(tickets[1]).toEqual({
      ...tickets[0],
      view: "handler",
      createdBy: "ben@example.com",
      mine: false,
      canChangeStatus: true,
      canForward: true,
      responsible: "treasurer",
      result: { priority: "high", summary: "Leak.", sentiment: "low", cardType: "urgent" },
    });
    expect(tickets[2]).toMatchObject({ responsible: null, result: null });
  });

  it("maps the ticket of a sender", async () => {
    expect(await answering(senderDetail).open(7)).toMatchObject({
      view: "sender",
      messages: [{ by: "committee", text: "Which floor?", createdAt: at }],
      changes: [{ by: "committee", status: "under_review", createdAt: at }],
    });
  });

  it("maps the ticket of the committee", async () => {
    expect(await answering(handlerDetail).open(7)).toMatchObject({
      view: "handler",
      messages: [
        {
          author: { email: "sam@example.com", role: "secretary", asAdmin: true },
          mine: false,
          text: "Which floor?",
          createdAt: at,
        },
      ],
      changes: [
        { kind: "status", value: "acting", mine: true, createdAt: at },
        { kind: "responsible", value: "treasurer", author: { asAdmin: true } },
      ],
    });
  });

  it.each([
    ["open", "/tickets/7", "GET", undefined],
    ["change", "/tickets/7", "PATCH", { status: "closed" }],
    ["reply", "/tickets/7/messages", "POST", { text: "Hi" }],
  ] as const)("%s calls %s", async (name, url, method, body) => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(handlerDetail));
    const client = createTicketClient({ fetchFn });

    await {
      open: () => client.open(7),
      change: () => client.change(7, { status: "closed" }),
      reply: () => client.reply(7, "Hi"),
    }[name]();

    const [calledUrl, init] = fetchFn.mock.calls[0];
    expect([calledUrl, init.method]).toEqual([url, method]);
    expect(init.body && JSON.parse(init.body)).toEqual(body);
  });

  it("change returns null when the ticket is not visible any more", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    expect(await createTicketClient({ fetchFn }).change(7, { responsible: "secretary" })).toBeNull();
  });

  it.each([
    { ...senderDetail, ticket: { ...sender, status: "done" } },
    { ...senderDetail, ticket: { ...sender, view: "king" } },
    { ...senderDetail, messages: [{ by: "secretary", text: "x", created_at: at }] },
    { ...handlerDetail, messages: [{ ...message, author: { ...author, role: "king" } }] },
    {
      ...handlerDetail,
      ticket: { ...handler, classification: { ...handler.classification, card_type: "banner" } },
    },
    { ...handlerDetail, history: [{ ...change, new: "treasurer" }] },
    { ...handlerDetail, history: [{ ...change, kind: "mood" }] },
    { ticket: sender },
    null,
  ])("rejects an unexpected shape %#", async (body) => {
    await expect(answering(body).open(7)).rejects.toMatchObject({ kind: "unknown" });
  });
});

describe("members", () => {
  const wire = { email: "sam@example.com", role: "secretary", is_admin: false };

  it.each([
    ["listMembers", "/members", "GET", undefined],
    ["addMember", "/members", "POST", { email: "sam@example.com", role: "secretary" }],
    ["changeRole", "/members", "PUT", { email: "sam@example.com", role: "secretary" }],
    ["removeMember", "/members/remove", "POST", { email: "eve@example.com" }],
  ] as const)("%s calls %s", async (name, url, method, body) => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse([wire]));
    const client = createTicketClient({ fetchFn });

    const members = await {
      listMembers: () => client.listMembers(),
      addMember: () => client.addMember("sam@example.com", "secretary"),
      changeRole: () => client.changeRole("sam@example.com", "secretary"),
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
