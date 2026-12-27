import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function GeneralCard(props: CardProps) {
  return <TicketCardShell {...props} type="general" title="General message" />;
}
