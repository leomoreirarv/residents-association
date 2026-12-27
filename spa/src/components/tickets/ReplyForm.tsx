import { useState, type FormEvent } from "react";
import { useAction } from "../../hooks/useAction";
import StatusLine from "../StatusLine";
import SubmitButton from "../SubmitButton";
import TextBox from "../TextBox";

interface Props {
  hint?: string;
  onSend: (text: string) => Promise<void>;
}

export default function ReplyForm({ hint, onSend }: Props) {
  const [text, setText] = useState("");
  const { busy, error, done, start, clearDone } = useAction();

  function change(next: string): void {
    setText(next);
    clearDone();
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    // The text stays in the box when sending fails.
    if (await start(() => onSend(text.trim()))) setText("");
  }

  return (
    <form className="form" onSubmit={submit}>
      <label htmlFor="reply-text" className="form__label">
        Write a reply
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
      <StatusLine text={done && "Reply sent."} />
    </form>
  );
}
