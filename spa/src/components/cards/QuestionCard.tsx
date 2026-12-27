import TicketCardShell, { type CardProps } from "./TicketCardShell";

export default function QuestionCard(props: CardProps) {
  return <TicketCardShell {...props} type="question" title="Question: the resident needs an answer" />;
}
