import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function ComplaintCard(props: CardProps) {
  return <TicketCardShell {...props} type="complaint" title="Complaint: the resident is unhappy" />;
}
