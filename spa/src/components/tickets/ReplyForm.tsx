import type { FormEvent } from "react";
import { useAction } from "../../hooks/useAction";
import StatusLine from "../StatusLine";
import SubmitButton from "../SubmitButton";
import TextBox from "../TextBox";

/** The text lives in TicketPage, because other parts of the page must know about it. */
export interface ReplyProps {
  text: string;
  onTextChange: (text: string) => void;
  onSend: (text: string) => Promise<void>;
}

interface Props extends ReplyProps {
  label: string;
  hint?: string;
}

export default function ReplyForm({ label, hint, text, onTextChange, onSend }: Props) {
  const { busy, error, done, start, clearDone } = useAction();

  function change(next: string): void {
    onTextChange(next);
    clearDone();
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    // The text stays in the box when sending fails.
    if (await start(() => onSend(text.trim()))) onTextChange("");
  }

  return (
    <form className="form" onSubmit={submit}>
      <label htmlFor="reply-text" className="form__label">
        {label}
      </label>
      <TextBox id="reply-text" rows={3} value={text} busy={busy} onChange={change} />
      {hint && <p className="hint">{hint}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div>
        <SubmitButton busy={busy} busyLabel="Sending" off={!text.trim()}>
          Send reply
        </SubmitButton>
      </div>
      <StatusLine success text={done && "Reply sent."} />
    </form>
  );
}
