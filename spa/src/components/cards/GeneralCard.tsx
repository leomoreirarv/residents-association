import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function GeneralCard({ result }: CardProps) {
  return <TicketCardShell result={result} type="general" title="General" />;
}
