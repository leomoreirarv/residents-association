import { useState, type FormEvent } from "react";
import type { SavedTicketsClient } from "../../api/ticketClient";
import { useAction } from "../../hooks/useAction";
import { ticketPath } from "../../lib/router";
import { isLoggedOut, sendErrorMessage } from "../../lib/ticketErrors";
import type { Receipt } from "../../types";
import Link from "../Link";
import PageTitle from "../PageTitle";
import SubmitButton from "../SubmitButton";
import TextBox from "../TextBox";

interface Props {
  client: SavedTicketsClient;
  /** Lives in App, so the text is still there after a look at the tickets. */
  text: string;
  onTextChange: (text: string) => void;
  onSessionEnded: () => void;
}

const QUESTION = "What do you want to tell the committee?";

export default function NewTicketPage({ client, text, onTextChange, onSessionEnded }: Props) {
  const [receipt, setReceipt] = useState<Receipt>();
  const { busy, error, start } = useAction(sendErrorMessage);

  async function send(): Promise<void> {
    try {
      setReceipt(await client.submit(text.trim()));
      onTextChange("");
    } catch (cause) {
      if (isLoggedOut(cause)) onSessionEnded();
      throw cause;
    }
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    void start(send);
  }

  if (receipt) return <Confirmation receipt={receipt} />;

  return (
    <form className="form" onSubmit={submit}>
      <PageTitle title="New ticket" className="question">
        <label htmlFor="ticket-text">{QUESTION}</label>
      </PageTitle>
      <TextBox
        id="ticket-text"
        rows={7}
        placeholder="Say what happened, where, and since when."
        value={text}
        busy={busy}
        onChange={onTextChange}
      />
      <p className="hint">The committee can read your ticket and see your email address.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div>
        <SubmitButton busy={busy} busyLabel="Sending" off={!text.trim()}>
          Send ticket
        </SubmitButton>
      </div>
    </form>
  );
}

/** Only the text of the API and a link. The heading gets the focus, so a screen reader reads it. */
function Confirmation({ receipt }: { receipt: Receipt }) {
  return (
    <section className="panel" aria-label="Ticket sent">
      <PageTitle title="Ticket sent" className="confirmation" focus>
        {receipt.message}
      </PageTitle>
      <div>
        <Link className="link" href={ticketPath(receipt.id)}>
          Follow ticket #{receipt.id}
        </Link>
      </div>
    </section>
  );
}
