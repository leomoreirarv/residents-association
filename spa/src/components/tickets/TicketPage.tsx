import { useCallback, useEffect, useRef, useState } from "react";
import type { SavedTicketsClient } from "../../api/ticketClient";
import { preview, responsibleLabel } from "../../lib/labels";
import { isLoggedOut, isNotFound, ticketErrorMessage } from "../../lib/ticketErrors";
import { titleOf } from "../../lib/ticketFilters";
import type { TicketChange, TicketDetail } from "../../types";
import CommitteeTicketView from "../committee/CommitteeTicketView";
import Link from "../Link";
import LoadError from "../LoadError";
import PageTitle from "../PageTitle";
import StatusLine from "../StatusLine";
import SenderTicketView from "./SenderTicketView";
import StatusBadge from "./StatusBadge";
import "./tickets.css";

interface Props {
  id: number;
  client: SavedTicketsClient;
  isAdmin: boolean;
  /** The list of the committee, with its filters. */
  listHref: string;
  /** A reply that is not sent yet. Lives in App, so it is still there after a look at a list. */
  replyText: string;
  onReplyChange: (text: string) => void;
  /** Tells the app which design fits. */
  onView: (view: TicketDetail["view"]) => void;
  /** The ticket went to another role. The text says so. */
  onLeave: (text: string) => void;
  onSessionEnded: () => void;
}

/** One ticket. The API decides which of the two views this person gets. */
export default function TicketPage(props: Props) {
  const { id, client, isAdmin, listHref, replyText, onReplyChange } = props;
  const { onView, onLeave, onSessionEnded } = props;
  const [detail, setDetail] = useState<TicketDetail>();
  const [loadError, setLoadError] = useState<unknown>();
  // False once the person is on another page. A slow answer must not change that page.
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  /** Around every call. Rethrows, so that each form shows its own error. */
  const watch = useCallback(
    async <T,>(call: Promise<T>): Promise<T> => {
      try {
        return await call;
      } catch (cause) {
        if (isLoggedOut(cause)) onSessionEnded();
        throw cause;
      }
    },
    [onSessionEnded],
  );

  const show = useCallback(
    (next: TicketDetail): void => {
      if (!open.current) return;
      setDetail(next);
      onView(next.view);
    },
    [onView],
  );

  const load = useCallback(async () => {
    setLoadError(undefined);
    try {
      show(await watch(client.open(id)));
    } catch (cause) {
      setLoadError(cause);
    }
  }, [client, id, show, watch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function change(values: TicketChange): Promise<void> {
    const next = await watch(client.change(id, values));
    if (next?.view === "handler") return show(next);
    // Gone, or now only visible as their own ticket. The page has asked about the reply.
    onReplyChange("");
    if (!open.current) return;
    const role = values.responsible && ` sent to the ${responsibleLabel(values.responsible)}`;
    onLeave(`Ticket #${id}${role ?? " changed"}. It is no longer in your list.`);
  }

  const reply = {
    text: replyText,
    onTextChange: onReplyChange,
    onSend: async (text: string) => show(await watch(client.reply(id, text))),
  };

  return (
    <div className="page">
      {detail?.view === "handler" && (
        <div>
          <Link className="button" href={listHref}>
            Back to tickets
          </Link>
        </div>
      )}
      <header className="ticket__header">
        <PageTitle title={`Ticket #${id}`}>
          {detail?.view === "handler" && `#${id} ${preview(titleOf(detail.ticket))}`}
        </PageTitle>
        {detail?.view === "sender" && <StatusBadge status={detail.ticket.status} />}
      </header>

      <StatusLine text={!detail && !loadError && "Loading the ticket"} />
      {loadError !== undefined && (
        <LoadError
          message={ticketErrorMessage(loadError)}
          onRetry={isNotFound(loadError) ? undefined : load}
        />
      )}

      {detail?.view === "sender" && <SenderTicketView detail={detail} reply={reply} />}
      {detail?.view === "handler" && (
        <CommitteeTicketView detail={detail} isAdmin={isAdmin} reply={reply} onChange={change} />
      )}
    </div>
  );
}
