import { describe, expect, it, vi } from "vitest";
import { TicketApiError, createTicketClient } from "../../src/api/ticketClient";

const wireResponse = {
  ticket_priority: "high",
  ticket_summary: "Water leak in the car park.",
  ticket_responsible: "chair_person",
  ticket_sentiment: "low",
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
      reply: "I am sorry to hear about this experience.",
    });
  });

  it.each([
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

  it("reports a network error when fetch fails", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await createTicketClient({ fetchFn })
      .classify("Hi")
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TicketApiError);
    expect((error as TicketApiError).kind).toBe("network");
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
