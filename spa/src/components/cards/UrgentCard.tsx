import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function UrgentCard({ result }: CardProps) {
  return <TicketCardShell result={result} type="urgent" title="Urgent" />;
}
