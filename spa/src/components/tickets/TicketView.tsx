import { useCallback, useEffect, useState, type FormEvent } from "react";
import { TICKET_MAX_LENGTH, type SavedTicketsClient } from "../../api/ticketClient";
import { dateLabel, roleLabel, statusLabel } from "../../lib/labels";
import { STATUS_CHOICES } from "../../lib/status";
import { isLoggedOut, ticketErrorMessage } from "../../lib/ticketErrors";
import type { Message, TicketDetail, TicketStatus } from "../../types";
import { TicketCard } from "../cards";
import "../ChatComposer.css";
import "../ChatExchange.css";
import StatusBadge from "./StatusBadge";
import { LoadError } from "./TicketsPage";

interface Props {
  id: number;
  client: SavedTicketsClient;
  committee: boolean;
  onBack: () => void;
  onSessionEnded: () => void;
}

/** One ticket: its status, the conversation, and a form for a reply. */
export default function TicketView({ id, client, committee, onBack, onSessionEnded }: Props) {
  const [detail, setDetail] = useState<TicketDetail>();
  const [loadError, setLoadError] = useState<string>();

  /** Shared by loading, the status and the reply. Rethrows, so each form shows its own error. */
  const run = useCallback(
    async (call: Promise<TicketDetail>): Promise<void> => {
      try {
        setDetail(await call);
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
    <div className="tickets">
      <div>
        <button type="button" className="button" onClick={onBack}>
          Back to the list
        </button>
      </div>

      {loadError && <LoadError message={loadError} onRetry={load} />}
      {!loadError && !detail && (
        <p className="tickets__note" role="status">
          Loading the ticket
        </p>
      )}

      {detail && (
        <>
          <header className="ticket__header">
            <h2 className="ticket__title">Ticket #{id}</h2>
            <StatusBadge status={detail.ticket.status} />
            <span className="row__meta">Last change: {dateLabel(detail.ticket.updatedAt)}</span>
          </header>

          {committee && (
            <StatusForm
              key={detail.ticket.status}
              status={detail.ticket.status}
              onSave={(status) => run(client.setStatus(id, status))}
            />
          )}

          <section className="exchange" aria-label="Conversation">
            <Bubble
              mine={detail.ticket.mine}
              who={detail.ticket.mine ? "You" : detail.ticket.createdBy}
              createdAt={detail.ticket.createdAt}
              text={detail.ticket.text}
            />
            <div className="bubble bubble--bot">
              <span className="who">Assistant</span>
              <TicketCard result={detail.ticket.result} />
            </div>
            {detail.messages.map((message, index) => (
              // Messages are only ever added at the end, so the index is a stable key.
              <Bubble key={index} {...message} who={authorLabel(message)} />
            ))}
          </section>

          <ReplyForm onSend={(text) => run(client.reply(id, text))} />
        </>
      )}
    </div>
  );
}

function authorLabel({ mine, author, authorRole }: Message): string {
  if (mine) return "You";
  return author ? `${roleLabel(authorRole)} · ${author}` : roleLabel(authorRole);
}

interface BubbleProps {
  mine: boolean;
  who: string;
  createdAt: string;
  text: string;
}

function Bubble({ mine, who, createdAt, text }: BubbleProps) {
  return (
    <article className={mine ? "bubble bubble--user" : "bubble bubble--bot"}>
      {/* No capitals here: an email address is easier to read as it is. */}
      <span className="who who--person">
        {who} · {dateLabel(createdAt)}
      </span>
      <p className="exchange__text">{text}</p>
    </article>
  );
}

/** Runs an action once at a time and keeps its error message. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function start(action: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      return true;
    } catch (cause) {
      setError(ticketErrorMessage(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, start };
}

interface StatusFormProps {
  status: TicketStatus;
  onSave: (status: TicketStatus) => Promise<void>;
}

function StatusForm({ status, onSave }: StatusFormProps) {
  const [choice, setChoice] = useState<TicketStatus | "">(status === "new" ? "" : status);
  const { busy, error, start } = useAction();

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (choice) void start(() => onSave(choice));
  }

  return (
    <form className="ticket__status" onSubmit={submit}>
      <label className="tickets__filter">
        Status
        <select
          className="select"
          value={choice}
          disabled={busy}
          onChange={(event) => setChoice(event.target.value as TicketStatus)}
        >
          {status === "new" && (
            <option value="" disabled>
              Choose a status
            </option>
          )}
          {STATUS_CHOICES.map((value) => (
            <option key={value} value={value}>
              {statusLabel(value)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="button" disabled={busy || !choice || choice === status}>
        Save status
      </button>
      {error && (
        <p className="tickets__error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function ReplyForm({ onSend }: { onSend: (text: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const { busy, error, start } = useAction();

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    // The text stays in the box when sending fails.
    if (await start(() => onSend(text.trim()))) setText("");
  }

  return (
    <form className="composer" onSubmit={submit}>
      <textarea
        className="composer__input"
        aria-label="Your reply"
        placeholder="Write a reply..."
        rows={3}
        maxLength={TICKET_MAX_LENGTH}
        value={text}
        disabled={busy}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="composer__footer">
        {error ? (
          <p className="tickets__error" role="alert">
            {error}
          </p>
        ) : (
          <span className="composer__hint">The committee and the resident can read this.</span>
        )}
        <button type="submit" className="button-main" disabled={busy || !text.trim()}>
          Send reply
        </button>
      </div>
    </form>
  );
}
