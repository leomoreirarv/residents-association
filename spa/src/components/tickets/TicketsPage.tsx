import { useCallback, useEffect, useState } from "react";
import type { SavedTicketsClient } from "../../api/ticketClient";
import { isLoggedOut, ticketErrorMessage } from "../../lib/ticketErrors";
import type { SavedTicket } from "../../types";
import TicketList from "./TicketList";
import TicketView from "./TicketView";
import "./tickets.css";

interface Props {
  client: SavedTicketsClient;
  committee: boolean;
  onSessionEnded: () => void;
}

/** The list of tickets, or one open ticket. */
export default function TicketsPage({ client, committee, onSessionEnded }: Props) {
  const [tickets, setTickets] = useState<SavedTicket[]>();
  const [error, setError] = useState<string>();
  const [openId, setOpenId] = useState<number>();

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

  if (openId !== undefined) {
    return (
      <TicketView
        key={openId}
        id={openId}
        client={client}
        committee={committee}
        onSessionEnded={onSessionEnded}
        onBack={() => {
          setOpenId(undefined);
          void load();
        }}
      />
    );
  }

  return (
    <div className="tickets">
      {error && <LoadError message={error} onRetry={load} />}
      {!error && !tickets && (
        <p className="tickets__note" role="status">
          Loading tickets
        </p>
      )}
      {tickets && <TicketList tickets={tickets} committee={committee} onOpen={setOpenId} />}
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="tickets__failed">
      <p className="tickets__error" role="alert">
        {message}
      </p>
      <button type="button" className="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
