import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function QuestionCard({ result }: CardProps) {
  return <TicketCardShell result={result} type="question" title="Question" />;
}
