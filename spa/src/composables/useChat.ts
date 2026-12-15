import { ref } from "vue";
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
  network: "Cannot reach the server. Check that the API is running.",
  unknown: "Something went wrong. Please try again.",
};

function messageFor(error: unknown): string {
  return ERROR_MESSAGES[error instanceof TicketApiError ? error.kind : "unknown"];
}

export function useChat(client: TicketClient) {
  const exchanges = ref<Exchange[]>([]); // newest first
  const isSending = ref(false);
  let nextId = 1;

  async function send(text: string): Promise<void> {
    const cleaned = text.trim();
    if (!cleaned || isSending.value) return;

    isSending.value = true;
    exchanges.value.unshift({ id: nextId++, userText: cleaned, status: "pending" });
    const exchange = exchanges.value[0]; // the reactive version of the new item

    try {
      exchange.result = await client.classify(cleaned);
      exchange.status = "done";
    } catch (error) {
      exchange.error = messageFor(error);
      exchange.status = "error";
    } finally {
      isSending.value = false;
    }
  }

  return { exchanges, isSending, send };
}
