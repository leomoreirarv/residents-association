import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type TicketClient } from "../../src/api/ticketClient";
import { useChat } from "../../src/hooks/useChat";
import type { TicketResult } from "../../src/types";

const result: TicketResult = {
  priority: "low",
  summary: "Bench is broken.",
  responsible: "secretary",
  sentiment: "normal",
  cardType: "general",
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
    const { result: chat } = renderHook(() => useChat(clientReturning(result)));

    expect(chat.current.exchanges).toEqual([]);
    expect(chat.current.isSending).toBe(false);
  });

  it("adds a finished exchange with the result", async () => {
    const { result: chat } = renderHook(() => useChat(clientReturning(result)));

    await act(() => chat.current.send("The bench is broken"));

    expect(chat.current.exchanges).toHaveLength(1);
    expect(chat.current.exchanges[0]).toMatchObject({
      userText: "The bench is broken",
      status: "done",
      result,
    });
    expect(chat.current.isSending).toBe(false);
  });

  it("sends the trimmed text to the client", async () => {
    const client = clientReturning(result);
    const { result: chat } = renderHook(() => useChat(client));

    await act(() => chat.current.send("  The bench is broken \n"));

    expect(client.classify).toHaveBeenCalledWith("The bench is broken");
  });

  it("shows a pending exchange while the request runs", async () => {
    let finish!: (value: TicketResult) => void;
    const client: TicketClient = {
      classify: () => new Promise<TicketResult>((resolve) => (finish = resolve)),
    };
    const { result: chat } = renderHook(() => useChat(client));

    let sending!: Promise<void>;
    act(() => {
      sending = chat.current.send("Hello");
    });

    expect(chat.current.isSending).toBe(true);
    expect(chat.current.exchanges[0].status).toBe("pending");

    await act(async () => {
      finish(result);
      await sending;
    });

    expect(chat.current.exchanges[0].status).toBe("done");
    expect(chat.current.isSending).toBe(false);
  });

  it("puts the newest exchange first", async () => {
    const { result: chat } = renderHook(() => useChat(clientReturning(result)));

    await act(() => chat.current.send("First"));
    await act(() => chat.current.send("Second"));

    expect(chat.current.exchanges.map((e) => e.userText)).toEqual(["Second", "First"]);
  });

  it.each(["", "   ", "\n\t"])("ignores blank text %j", async (text) => {
    const client = clientReturning(result);
    const { result: chat } = renderHook(() => useChat(client));

    await act(() => chat.current.send(text));

    expect(client.classify).not.toHaveBeenCalled();
    expect(chat.current.exchanges).toEqual([]);
  });

  it("ignores a new message while one is being sent", async () => {
    let finish!: (value: TicketResult) => void;
    const classify = vi.fn(() => new Promise<TicketResult>((resolve) => (finish = resolve)));
    const { result: chat } = renderHook(() => useChat({ classify }));

    let first!: Promise<void>;
    await act(async () => {
      first = chat.current.send("First");
      // Same render: the second call must still be ignored.
      await chat.current.send("Second");
    });
    await act(async () => {
      finish(result);
      await first;
    });

    expect(classify).toHaveBeenCalledTimes(1);
    expect(chat.current.exchanges).toHaveLength(1);
  });

  it.each([
    ["invalid", "Please write a message first."],
    ["unavailable", "The ticket could not be classified. Please try again."],
    ["logged_out", "This message was not sent, because you were logged out."],
    ["too_fast", "You are sending messages too fast. Please wait a minute and try again."],
    ["daily_limit", "The daily limit is reached. Please try again tomorrow."],
    ["network", "Cannot reach the server. Check that the API is running."],
    ["unknown", "Something went wrong. Please try again."],
  ] as const)("shows a friendly message for the error kind %s", async (kind, message) => {
    const client = clientFailing(new TicketApiError(kind, "technical detail"));
    const { result: chat } = renderHook(() => useChat(client));

    await act(() => chat.current.send("Hello"));

    expect(chat.current.exchanges[0]).toMatchObject({ status: "error", error: message });
    expect(chat.current.isSending).toBe(false);
  });

  it("reports the end of the session only for a 401", async () => {
    const onSessionEnded = vi.fn();
    const send = async (kind: "logged_out" | "network") => {
      const client = clientFailing(new TicketApiError(kind, "x"));
      const { result: chat } = renderHook(() => useChat(client, onSessionEnded));
      await act(() => chat.current.send("Hello"));
    };

    await send("network");
    expect(onSessionEnded).not.toHaveBeenCalled();

    await send("logged_out");
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });

  it("shows the generic message for errors that are not API errors", async () => {
    const { result: chat } = renderHook(() => useChat(clientFailing(new Error("boom"))));

    await act(() => chat.current.send("Hello"));

    expect(chat.current.exchanges[0]).toMatchObject({
      status: "error",
      error: "Something went wrong. Please try again.",
    });
  });
});
