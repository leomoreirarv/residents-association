import { statusLabel } from "../../lib/labels";
import type { SenderDetail } from "../../types";
import ReplyForm from "./ReplyForm";
import Timeline, { type Entry } from "./Timeline";

interface Props {
  detail: SenderDetail;
  onReply: (text: string) => Promise<void>;
}

/** What the person who sent the ticket sees: only "You" and "Committee". */
export default function SenderTicketView({ detail, onReply }: Props) {
  return (
    <>
      <Timeline entries={toEntries(detail)} />
      <ReplyForm onSend={onReply} />
    </>
  );
}

const names = { you: "You", committee: "Committee" };

function toEntries({ ticket, messages, changes }: SenderDetail): Entry[] {
  const replies = messages.map(
    ({ by, text, createdAt }): Entry => ({ who: names[by], what: "replied", at: createdAt, text }),
  );
  const statuses = changes.map(
    ({ by, status, createdAt }): Entry => ({
      who: names[by],
      what: `changed the status to ${statusLabel(status)}`,
      at: createdAt,
    }),
  );
  return [
    { who: names.you, what: "sent the ticket", at: ticket.createdAt, text: ticket.text },
    ...[...replies, ...statuses].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
  ];
}
