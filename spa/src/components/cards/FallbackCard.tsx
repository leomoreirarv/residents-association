import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function FallbackCard({ result }: CardProps) {
  return <TicketCardShell result={result} type="fallback" title="Ticket" />;
}
