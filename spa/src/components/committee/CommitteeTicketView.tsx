import {
  priorityLabel,
  responsibleLabel,
  roleLabel,
  sentimentLabel,
  statusLabel,
  timeLabel,
} from "../../lib/labels";
import type { HandlerDetail, HandlerMessage, TicketChange } from "../../types";
import { TicketCard } from "../cards";
import ReplyForm, { type ReplyProps } from "../tickets/ReplyForm";
import { byTime, type Entry } from "../tickets/Timeline";
import ChangeForm from "./ChangeForm";
import "./committee.css";

interface Props {
  detail: HandlerDetail;
  isAdmin: boolean;
  reply: ReplyProps;
  onChange: (values: TicketChange) => Promise<void>;
}

/** What the people see who work on the ticket. */
export default function CommitteeTicketView({ detail, isAdmin, reply, onChange }: Props) {
  const { ticket } = detail;
  const { result } = ticket;

  return (
    <div className="ticket">
      <TicketCard ticket={ticket} />

      <section className="panel ticket__side">
        <ChangeForm
          ticket={ticket}
          // An admin still sees the ticket after sending it to another role.
          losesReply={!isAdmin && reply.text.trim() !== ""}
          onSave={onChange}
        />
        <dl className="facts">
          <dt>Priority</dt>
          <dd>{result ? priorityLabel(result.priority) : "Not sorted"}</dd>
          <dt>Tone</dt>
          <dd>{result ? sentimentLabel(result.sentiment) : "Not sorted"}</dd>
          <dt>Resident</dt>
          <dd>{ticket.createdBy}</dd>
          <dt>Received</dt>
          <dd>
            <time dateTime={ticket.createdAt}>{timeLabel(ticket.createdAt)}</time>
          </dd>
        </dl>
      </section>

      <section className="panel ticket__history">
        <h2 className="panel__title">History and replies</h2>
        <History entries={toEntries(detail)} />
        <ReplyForm {...reply} label="Reply to the resident" hint="The resident can read this." />
      </section>
    </div>
  );
}

function toEntries({ ticket, messages, changes }: HandlerDetail): Entry[] {
  const replies = messages.map(
    (message): Entry => ({
      who: nameOf(message, ticket.createdBy),
      what: "replied",
      at: message.createdAt,
      text: message.text,
    }),
  );
  const others = changes.map(
    (change): Entry => ({
      who: nameOf(change, ticket.createdBy),
      what:
        change.kind === "status"
          ? `changed the status to ${statusLabel(change.value)}`
          : `sent the ticket to the ${responsibleLabel(change.value)}`,
      at: change.createdAt,
    }),
  );
  const sent = {
    who: ticket.mine ? "You" : ticket.createdBy,
    what: "sent the ticket",
    at: ticket.createdAt,
  };
  return [sent, ...byTime([...replies, ...others])];
}

function nameOf({ author, mine }: Pick<HandlerMessage, "author" | "mine">, sender: string): string {
  if (mine) return "You";
  // The same name as in the first entry, so everybody sees that it is the same person.
  if (author.email === sender) return sender;
  return `${author.asAdmin ? "Admin" : roleLabel(author.role)} (${author.email})`;
}

function History({ entries }: { entries: Entry[] }) {
  return (
    <ol className="history" aria-label="History">
      {entries.map(({ who, what, at, text }, index) => (
        // Entries are only ever added at the end, so the index is a stable key.
        <li key={index} className="history__entry">
          <time dateTime={at}>{timeLabel(at)}</time>
          <div>
            <p className="history__line">
              <strong>{who}</strong> {what}
            </p>
            {text && <p className="written">{text}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
