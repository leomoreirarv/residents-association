import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function UrgentCard(props: CardProps) {
  return <TicketCardShell {...props} type="urgent" title="Urgent: needs action now" />;
}
