import { priorityLabel, responsibleLabel, sentimentLabel } from "../../lib/labels";
import type { TicketResult } from "../../types";
import "./cards.css";

export interface CardProps {
  result: TicketResult;
}

interface ShellProps extends CardProps {
  /** Used for styling: data-card-type="urgent" and so on. */
  type: string;
  title: string;
}

/** The parts every card shares: title, reply, summary and the three badges. */
export default function TicketCardShell({ result, type, title }: ShellProps) {
  return (
    <section className="card" data-card-type={type}>
      <h2 className="card__title">{title}</h2>
      <p className="card__reply">{result.reply}</p>
      <p className="card__summary">
        <span className="card__summary-label">Summary</span>
        {result.summary}
      </p>
      <ul className="badges">
        <li className="badge" data-priority={result.priority}>
          {priorityLabel(result.priority)}
        </li>
        <li className="badge" data-sentiment={result.sentiment}>
          {sentimentLabel(result.sentiment)}
        </li>
        <li className="badge" data-responsible>
          {responsibleLabel(result.responsible)}
        </li>
      </ul>
    </section>
  );
}
