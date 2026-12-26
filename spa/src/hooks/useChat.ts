import { useCallback, useRef, useState } from "react";
import { TicketApiError, type ErrorKind, type TicketClient } from "../api/ticketClient";
import type { TicketResult } from "../types";

export interface Exchange {
  id: number;
  userText: string;
  status: "pending" | "done" | "error";
  result?: TicketResult;
  error?: string;
}

const ERROR_MESSAGES: Record<ErrorKind, string> = {
  invalid: "Please write a message first.",
  unavailable: "The ticket could not be classified. Please try again.",
  logged_out: "This message was not sent, because you were logged out.",
  too_fast: "You are sending messages too fast. Please wait a minute and try again.",
  daily_limit: "The daily limit is reached. Please try again tomorrow.",
  not_allowed: "Your account cannot send tickets.",
  not_found: "Something went wrong. Please try again.",
  network: "Cannot reach the server. Check that the API is running.",
  unknown: "Something went wrong. Please try again.",
};

function messageFor(error: unknown): string {
  return ERROR_MESSAGES[error instanceof TicketApiError ? error.kind : "unknown"];
}

export function useChat(client: TicketClient, onSessionEnded?: () => void) {
  const [exchanges, setExchanges] = useState<Exchange[]>([]); // newest first
  const [isSending, setIsSending] = useState(false);
  // A ref, not state: it must be right even when send is called twice in the same render.
  const sending = useRef(false);
  const nextId = useRef(1);

  const send = useCallback(
    async (text: string): Promise<void> => {
      const cleaned = text.trim();
      if (!cleaned || sending.current) return;

      sending.current = true;
      setIsSending(true);
      const id = nextId.current++;
      setExchanges((current) => [{ id, userText: cleaned, status: "pending" }, ...current]);
      const update = (patch: Partial<Exchange>) =>
        setExchanges((current) => current.map((e) => (e.id === id ? { ...e, ...patch } : e)));

      try {
        const result = await client.classify(cleaned);
        update({ status: "done", result });
      } catch (error) {
        update({ status: "error", error: messageFor(error) });
        if (error instanceof TicketApiError && error.kind === "logged_out") onSessionEnded?.();
      } finally {
        sending.current = false;
        setIsSending(false);
      }
    },
    [client, onSessionEnded],
  );

  return { exchanges, isSending, send };
}
