import { useCallback, useEffect, useState } from "react";
import type { SavedTicketsClient } from "../../api/ticketClient";
import { navigate } from "../../lib/router";
import { isLoggedOut, ticketErrorMessage } from "../../lib/ticketErrors";
import type { TicketDetail } from "../../types";
import LoadError from "../LoadError";
import Loading from "../Loading";
import PageTitle from "../PageTitle";
import HandlerTicketView from "./HandlerTicketView";
import SenderTicketView from "./SenderTicketView";
import StatusBadge from "./StatusBadge";
import "./tickets.css";

interface Props {
  id: number;
  client: SavedTicketsClient;
  onSessionEnded: () => void;
}

/** One ticket. The API decides which of the two views this person gets. */
export default function TicketPage({ id, client, onSessionEnded }: Props) {
  const [detail, setDetail] = useState<TicketDetail>();
  const [loadError, setLoadError] = useState<string>();

  /** Shared by loading and every form. Rethrows, so that each form shows its own error. */
  const run = useCallback(
    async (call: Promise<TicketDetail | null>): Promise<void> => {
      try {
        const next = await call;
        if (next) setDetail(next);
        // The ticket went to another role, and this person cannot see it any more.
        else navigate("/tickets");
      } catch (cause) {
        if (isLoggedOut(cause)) onSessionEnded();
        throw cause;
      }
    },
    [onSessionEnded],
  );

  const load = useCallback(async () => {
    setLoadError(undefined);
    try {
      await run(client.open(id));
    } catch (cause) {
      setLoadError(ticketErrorMessage(cause));
    }
  }, [client, id, run]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="page">
      <header className="ticket__header">
        <PageTitle title={`Ticket #${id}`} />
        {detail && <StatusBadge status={detail.ticket.status} />}
      </header>

      <Loading text={!detail && !loadError && "Loading the ticket"} />
      {loadError && <LoadError message={loadError} onRetry={load} />}

      {detail?.view === "sender" && (
        <SenderTicketView detail={detail} onReply={(text) => run(client.reply(id, text))} />
      )}
      {detail?.view === "handler" && (
        <HandlerTicketView
          detail={detail}
          onReply={(text) => run(client.reply(id, text))}
          onStatus={(status) => run(client.setStatus(id, status))}
          onForward={(role) => run(client.forward(id, role))}
        />
      )}
    </div>
  );
}
