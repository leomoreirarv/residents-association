import { useCallback, useEffect, useState } from "react";
import type { SavedTicketsClient } from "../api/ticketClient";
import { isLoggedOut, ticketErrorMessage } from "../lib/ticketErrors";
import type { SavedTicket } from "../types";

/** Loads every ticket that this person may see. */
export function useTickets(client: SavedTicketsClient, onSessionEnded: () => void) {
  const [tickets, setTickets] = useState<SavedTicket[]>();
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setError(undefined);
    try {
      setTickets(await client.list());
    } catch (cause) {
      setError(ticketErrorMessage(cause));
      if (isLoggedOut(cause)) onSessionEnded();
    }
  }, [client, onSessionEnded]);

  useEffect(() => {
    void load();
  }, [load]);

  return { tickets, error, load };
}
