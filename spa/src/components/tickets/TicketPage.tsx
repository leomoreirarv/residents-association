import { useCallback, useEffect, useState } from "react";
import type { SavedTicketsClient } from "../../api/ticketClient";
import { navigate } from "../../lib/router";
import { isLoggedOut, isNotFound, ticketErrorMessage } from "../../lib/ticketErrors";
import type { TicketDetail } from "../../types";
import LoadError from "../LoadError";
import PageTitle from "../PageTitle";
import StatusLine from "../StatusLine";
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
  const [loadError, setLoadError] = useState<unknown>();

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
      setLoadError(cause);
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

      <StatusLine text={!detail && !loadError && "Loading the ticket"} />
      {loadError !== undefined && (
        <LoadError
          message={ticketErrorMessage(loadError)}
          onRetry={isNotFound(loadError) ? undefined : load}
        />
      )}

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
