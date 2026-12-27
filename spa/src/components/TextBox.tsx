import { TICKET_MAX_LENGTH } from "../api/ticketClient";

/** Show the counter only near the limit, so it is not noise for short texts. */
const COUNTER_FROM = TICKET_MAX_LENGTH - 200;

interface Props {
  /** The label is outside: <label htmlFor={id}>. */
  id: string;
  value: string;
  rows: number;
  placeholder?: string;
  busy: boolean;
  onChange: (value: string) => void;
}

/** Enter starts a new line. Only the button of the form sends. */
export default function TextBox({ id, value, rows, placeholder, busy, onChange }: Props) {
  const counter = value.length >= COUNTER_FROM;

  return (
    <>
      <textarea
        id={id}
        className="text-box"
        rows={rows}
        maxLength={TICKET_MAX_LENGTH}
        placeholder={placeholder}
        aria-describedby={counter ? `${id}-counter` : undefined}
        value={value}
        readOnly={busy}
        onChange={(event) => onChange(event.target.value)}
      />
      {counter && (
        <p id={`${id}-counter`} className="hint">
          {value.length} of {TICKET_MAX_LENGTH} characters
        </p>
      )}
    </>
  );
}
