import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type TicketClient } from "../../src/api/ticketClient";
import { useChat } from "../../src/composables/useChat";
import type { TicketResult } from "../../src/types";

const result: TicketResult = {
  priority: "low",
  summary: "Bench is broken.",
  responsible: "secretary",
  sentiment: "normal",
  reply: "Thank you for your message.",
};

function clientReturning(value: TicketResult): TicketClient {
  return { classify: vi.fn().mockResolvedValue(value) };
}

function clientFailing(error: unknown): TicketClient {
  return { classify: vi.fn().mockRejectedValue(error) };
}

describe("useChat", () => {
  it("starts empty and idle", () => {
    const chat = useChat(clientReturning(result));

    expect(chat.exchanges.value).toEqual([]);
    expect(chat.isSending.value).toBe(false);
  });

  it("adds a finished exchange with the result", async () => {
    const chat = useChat(clientReturning(result));

    await chat.send("The bench is broken");

    expect(chat.exchanges.value).toHaveLength(1);
    expect(chat.exchanges.value[0]).toMatchObject({
      userText: "The bench is broken",
      status: "done",
      result,
    });
    expect(chat.isSending.value).toBe(false);
  });

  it("sends the trimmed text to the client", async () => {
    const client = clientReturning(result);

    await useChat(client).send("  The bench is broken \n");

    expect(client.classify).toHaveBeenCalledWith("The bench is broken");
  });

  it("shows a pending exchange while the request runs", async () => {
    let finish!: (value: TicketResult) => void;
    const client: TicketClient = {
      classify: () => new Promise<TicketResult>((resolve) => (finish = resolve)),
    };
    const chat = useChat(client);

    const sending = chat.send("Hello");

    expect(chat.isSending.value).toBe(true);
    expect(chat.exchanges.value[0].status).toBe("pending");

    finish(result);
    await sending;

    expect(chat.exchanges.value[0].status).toBe("done");
    expect(chat.isSending.value).toBe(false);
  });

  it("puts the newest exchange first", async () => {
    const chat = useChat(clientReturning(result));

    await chat.send("First");
    await chat.send("Second");

    expect(chat.exchanges.value.map((e) => e.userText)).toEqual(["Second", "First"]);
  });

  it.each(["", "   ", "\n\t"])("ignores blank text %j", async (text) => {
    const client = clientReturning(result);
    const chat = useChat(client);

    await chat.send(text);

    expect(client.classify).not.toHaveBeenCalled();
    expect(chat.exchanges.value).toEqual([]);
  });

  it("ignores a new message while one is being sent", async () => {
    let finish!: (value: TicketResult) => void;
    const classify = vi.fn(() => new Promise<TicketResult>((resolve) => (finish = resolve)));
    const chat = useChat({ classify });

    const first = chat.send("First");
    await chat.send("Second");
    finish(result);
    await first;

    expect(classify).toHaveBeenCalledTimes(1);
    expect(chat.exchanges.value).toHaveLength(1);
  });

  it.each([
    ["invalid", "Please write a message first."],
    ["unavailable", "The ticket could not be classified. Please try again."],
    ["network", "Cannot reach the server. Check that the API is running."],
    ["unknown", "Something went wrong. Please try again."],
  ] as const)("shows a friendly message for the error kind %s", async (kind, message) => {
    const chat = useChat(clientFailing(new TicketApiError(kind, "technical detail")));

    await chat.send("Hello");

    expect(chat.exchanges.value[0]).toMatchObject({ status: "error", error: message });
    expect(chat.isSending.value).toBe(false);
  });

  it("shows the generic message for errors that are not API errors", async () => {
    const chat = useChat(clientFailing(new Error("boom")));

    await chat.send("Hello");

    expect(chat.exchanges.value[0]).toMatchObject({
      status: "error",
      error: "Something went wrong. Please try again.",
    });
  });
});
