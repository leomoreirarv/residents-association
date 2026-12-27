import { useState, type FormEvent } from "react";
import { useAction } from "../../hooks/useAction";
import { responsibleLabel, roleLabel, statusLabel } from "../../lib/labels";
import { RESPONSIBLES } from "../../lib/roles";
import { STATUS_CHOICES } from "../../lib/status";
import type { HandlerDetail, HandlerMessage, Responsible, TicketStatus } from "../../types";
import { TicketCard } from "../cards";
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

  return (
    <>
      <TicketCard result={ticket.result} responsible={ticket.responsible} />

      {ticket.canForward && !ticket.responsible && (
        <ChoiceForm
          label="Responsible"
          placeholder="Choose a role"
          button="Send to this role"
          options={RESPONSIBLES.map((role) => [role, responsibleLabel(role)])}
          onSave={onForward}
        />
      )}
      {ticket.canChangeStatus && (
        <ChoiceForm
          key={ticket.status}
          label="Status"
          placeholder={ticket.status === "new" ? "Choose a status" : undefined}
          button="Save status"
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
          ...messages.map(toEntry),
        ]}
      />
      <ReplyForm hint="The committee and the resident can read this." onSend={onReply} />
    </>
  );
}

function toEntry({ author, mine, text, createdAt }: HandlerMessage): Entry {
  const role = author.asAdmin ? "Admin" : roleLabel(author.role);
  const who = mine ? "You" : `${role} · ${author.email}`;
  return { who, what: "replied", at: createdAt, text };
}

interface ChoiceFormProps<T extends string> {
  label: string;
  button: string;
  /** Shown while nothing is chosen. */
  placeholder?: string;
  saved?: T;
  options: [T, string][];
  onSave: (choice: T) => Promise<void>;
}

/** One select and a button that saves it, so a wrong key changes nothing. */
function ChoiceForm<T extends string>(props: ChoiceFormProps<T>) {
  const { label, button, placeholder, saved, options, onSave } = props;
  const [choice, setChoice] = useState<T | "">(saved ?? "");
  const { busy, error, start } = useAction();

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
          onChange={(event) => setChoice(event.target.value as T)}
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
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
