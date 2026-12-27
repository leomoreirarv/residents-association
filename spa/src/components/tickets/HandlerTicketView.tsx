import { useState, type FormEvent } from "react";
import { useAction } from "../../hooks/useAction";
import { focusTitle } from "../../lib/focus";
import { responsibleLabel, roleLabel, statusLabel } from "../../lib/labels";
import { RESPONSIBLES } from "../../lib/roles";
import { STATUS_CHOICES } from "../../lib/status";
import type { HandlerDetail, HandlerMessage, Responsible, TicketStatus } from "../../types";
import { TicketCard } from "../cards";
import StatusLine from "../StatusLine";
import SubmitButton from "../SubmitButton";
import ReplyForm from "./ReplyForm";
import Timeline, { type Entry } from "./Timeline";

interface Props {
  detail: HandlerDetail;
  onReply: (text: string) => Promise<void>;
  onStatus: (status: TicketStatus) => Promise<void>;
  onForward: (role: Responsible) => Promise<void>;
}

/** What the committee sees. Its own design comes with the dashboard. */
export default function HandlerTicketView({ detail, onReply, onStatus, onForward }: Props) {
  const { ticket, messages } = detail;

  async function giveTo(role: Responsible): Promise<void> {
    await onForward(role);
    focusTitle(); // this form disappears once somebody has the ticket
  }

  return (
    <>
      <TicketCard result={ticket.result} responsible={ticket.responsible} />

      {ticket.canForward && !ticket.responsible && (
        <ChoiceForm
          label="Responsible"
          placeholder="Choose a role"
          button="Send to this role"
          options={RESPONSIBLES.map((role) => [role, responsibleLabel(role)])}
          onSave={giveTo}
        />
      )}
      {ticket.canChangeStatus && (
        <ChoiceForm
          label="Status"
          placeholder={ticket.status === "new" ? "Choose a status" : undefined}
          button="Save status"
          doneText="Status saved."
          saved={ticket.status === "new" ? undefined : ticket.status}
          options={STATUS_CHOICES.map((status) => [status, statusLabel(status)])}
          onSave={onStatus}
        />
      )}

      <Timeline
        entries={[
          {
            who: ticket.mine ? "You" : ticket.createdBy,
            what: "sent the ticket",
            at: ticket.createdAt,
            text: ticket.text,
          },
          ...messages.map((message) => toEntry(message, ticket.createdBy)),
        ]}
      />
      <ReplyForm hint="The committee and the resident can read this." onSend={onReply} />
    </>
  );
}

function toEntry(message: HandlerMessage, sender: string): Entry {
  return { who: nameOf(message, sender), what: "replied", at: message.createdAt, text: message.text };
}

function nameOf({ author, mine }: HandlerMessage, sender: string): string {
  if (mine) return "You";
  // The same name as in the first entry, so everybody sees that it is the same person.
  if (author.email === sender) return sender;
  return `${author.asAdmin ? "Admin" : roleLabel(author.role)} · ${author.email}`;
}

interface ChoiceFormProps<T extends string> {
  label: string;
  button: string;
  /** Said after saving. Not needed for a form that disappears then. */
  doneText?: string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  saved?: T;
  options: [T, string][];
  onSave: (choice: T) => Promise<void>;
}

/** One select and a button that saves it, so a wrong key changes nothing. */
function ChoiceForm<T extends string>(props: ChoiceFormProps<T>) {
  const { label, button, doneText, placeholder, saved, options, onSave } = props;
  const [choice, setChoice] = useState<T | "">(saved ?? "");
  const { busy, error, done, start, clearDone } = useAction();

  // Follow a newly saved value. A "key" would build a new form, and the button lose the focus.
  const [lastSaved, setLastSaved] = useState(saved);
  if (saved !== lastSaved) {
    setLastSaved(saved);
    setChoice(saved ?? "");
  }

  function change(next: T): void {
    setChoice(next);
    clearDone();
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (choice) void start(() => onSave(choice));
  }

  return (
    <form className="ticket__choice" onSubmit={submit}>
      <label className="tickets__filter">
        {label}
        <select
          className="select"
          value={choice}
          onChange={(event) => change(event.target.value as T)}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
      <SubmitButton
        className="button"
        busy={busy}
        busyLabel="Saving"
        off={!choice || choice === saved}
      >
        {button}
      </SubmitButton>
      <StatusLine text={done && (doneText ?? false)} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
