import { priorityLabel, responsibleLabel, sentimentLabel } from "../../lib/labels";
import type { Responsible, TicketResult } from "../../types";
import "./cards.css";

export interface CardProps {
  result: TicketResult;
  /** null while nobody has this ticket. */
  responsible: Responsible | null;
}

interface ShellProps extends Omit<CardProps, "result"> {
  /** null: the model has not sorted the ticket. */
  result: TicketResult | null;
  /** Used for styling: data-card-type="urgent" and so on. */
  type: string;
  title: string;
}

/** The parts every card shares: title, summary and the badges. */
export default function TicketCardShell({ result, responsible, type, title }: ShellProps) {
  return (
    <section className="panel card" data-card-type={type}>
      <h2 className="card__title">{title}</h2>
      <p className="card__summary">
        {result ? result.summary : "There is no summary. Read the text of the resident below."}
      </p>
      <ul className="badges">
        {result && (
          <>
            <li className="badge" data-priority={result.priority}>
              {priorityLabel(result.priority)}
            </li>
            <li className="badge" data-sentiment={result.sentiment}>
              {sentimentLabel(result.sentiment)}
            </li>
          </>
        )}
        <li className="badge" data-responsible>
          {responsible ? responsibleLabel(responsible) : "Nobody responsible yet"}
        </li>
      </ul>
    </section>
  );
}
