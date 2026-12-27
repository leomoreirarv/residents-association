import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function FallbackCard(props: CardProps) {
  return <TicketCardShell {...props} type="fallback" title="Ticket" />;
}
