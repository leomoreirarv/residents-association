import { useCallback, useEffect, useState } from "react";
import type { SavedTicketsClient } from "../../api/ticketClient";
import { isLoggedOut, ticketErrorMessage } from "../../lib/ticketErrors";
import type { SavedTicket } from "../../types";
import LoadError from "../LoadError";
import PageTitle from "../PageTitle";
import StatusLine from "../StatusLine";
import MyTicketList from "./MyTicketList";
import TicketList from "./TicketList";
import "./tickets.css";

interface Props {
  title: string;
  client: SavedTicketsClient;
  committee: boolean;
  onSessionEnded: () => void;
}

export default function TicketsPage({ title, client, committee, onSessionEnded }: Props) {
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

  return (
    <div className="page">
      <PageTitle title={title} />
      <StatusLine text={!tickets && !error && "Loading tickets"} />
      {error && <LoadError message={error} onRetry={load} />}
      {tickets && (committee ? <TicketList tickets={tickets} /> : <MyTicketList tickets={tickets} />)}
    </div>
  );
}
