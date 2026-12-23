import { useState, type KeyboardEvent } from "react";
import { TICKET_MAX_LENGTH } from "../api/ticketClient";
import "./ChatComposer.css";

/** Show the counter only near the limit, so it is not noise for short messages. */
const COUNTER_FROM = TICKET_MAX_LENGTH - 200;

interface Props {
  disabled?: boolean;
  onSend: (text: string) => void;
}

export default function ChatComposer({ disabled = false, onSend }: Props) {
  const [text, setText] = useState("");
  const canSend = !disabled && text.trim().length > 0;

  function submit(): void {
    if (!canSend) return;
    onSend(text.trim());
    setText("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    // Enter sends. Shift+Enter adds a new line. Ignore Enter while an IME is composing.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <div className="composer">
      <textarea
        className="composer__input"
        aria-label="Your message"
        placeholder="Write a message to the Residents Association..."
        rows={4}
        maxLength={TICKET_MAX_LENGTH}
        value={text}
        disabled={disabled}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <div className="composer__footer">
        <span className="composer__hint">
          {text.length >= COUNTER_FROM
            ? `${text.length} of ${TICKET_MAX_LENGTH} characters`
            : "Enter to send · Shift+Enter for a new line"}
        </span>
        <button type="button" className="composer__send" disabled={!canSend} onClick={submit}>
          Send
        </button>
      </div>
    </div>
  );
}
