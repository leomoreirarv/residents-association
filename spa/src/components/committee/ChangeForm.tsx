import { useId, useState, type FormEvent } from "react";
import { useAction } from "../../hooks/useAction";
import { responsibleLabel, statusLabel } from "../../lib/labels";
import { RESPONSIBLES } from "../../lib/roles";
import { STATUS_CHOICES } from "../../lib/status";
import type { HandlerTicket, Responsible, TicketChange, TicketStatus } from "../../types";
import StatusLine from "../StatusLine";
import SubmitButton from "../SubmitButton";

interface Props {
  ticket: HandlerTicket;
  /** There is a reply that is not sent, and it is lost when the ticket goes to another role. */
  losesReply: boolean;
  onSave: (values: TicketChange) => Promise<void>;
}

/** Status and responsible role, with one button. The API saves both, or nothing. */
export default function ChangeForm({ ticket, losesReply, onSave }: Props) {
  // Only what the person chose. The rest follows the saved ticket.
  const [chosen, setChosen] = useState<TicketChange>({});
  const [asking, setAsking] = useState(false);
  const { busy, error, done, start, clearDone } = useAction();
  const warningId = useId();

  const status = chosen.status ?? ticket.status;
  const responsible = chosen.responsible ?? ticket.responsible;
  // Only real changes. So we never undo what somebody else saved in the meantime.
  const values: TicketChange = {
    ...(status !== ticket.status && { status }),
    ...(responsible && responsible !== ticket.responsible && { responsible }),
  };

  function choose(value: TicketChange): void {
    setChosen({ ...chosen, ...value });
    setAsking(false);
    clearDone();
  }

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (values.responsible && losesReply && !asking) return setAsking(true);
    if (await start(() => onSave(values))) setChosen({});
  }

  function backToReply(): void {
    setAsking(false);
    document.getElementById("reply-text")?.focus();
  }

  return (
    <form className="form" onSubmit={submit}>
      <h2 className="panel__title">Change this ticket</h2>
      {ticket.canChangeStatus && (
        <label className="field">
          Status
          <select
            className="select"
            value={status}
            onChange={(event) => choose({ status: event.target.value as TicketStatus })}
          >
            {ticket.status === "new" && (
              <option value="new" disabled>
                New
              </option>
            )}
            {STATUS_CHOICES.map((value) => (
              <option key={value} value={value}>
                {statusLabel(value)}
              </option>
            ))}
          </select>
        </label>
      )}
      {ticket.canForward && (
        <label className="field">
          Responsible
          <select
            className="select"
            value={responsible ?? ""}
            onChange={(event) => choose({ responsible: event.target.value as Responsible })}
          >
            {!ticket.responsible && (
              <option value="" disabled>
                Choose a role
              </option>
            )}
            {RESPONSIBLES.map((value) => (
              <option key={value} value={value}>
                {responsibleLabel(value)}
              </option>
            ))}
          </select>
        </label>
      )}

      {asking && values.responsible ? (
        <div className="form">
          <p id={warningId} className="error">
            Your reply is not sent yet. You lose it when you send the ticket to the{" "}
            {responsibleLabel(values.responsible)}.
          </p>
          {/* Takes the focus, because the button that somebody pressed is gone. */}
          <button
            type="button"
            className="button"
            autoFocus
            aria-describedby={warningId}
            onClick={backToReply}
          >
            Back to my reply
          </button>
          <SubmitButton className="button" busy={busy} busyLabel="Saving">
            Save without my reply
          </SubmitButton>
        </div>
      ) : (
        <SubmitButton busy={busy} busyLabel="Saving" off={Object.keys(values).length === 0}>
          Save changes
        </SubmitButton>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <StatusLine success text={done && "Changes saved."} />
    </form>
  );
}
