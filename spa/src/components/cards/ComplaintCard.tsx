import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function ComplaintCard({ result }: CardProps) {
  return <TicketCardShell result={result} type="complaint" title="Complaint" />;
}
