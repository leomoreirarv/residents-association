import "./cards.css";

export interface CardProps {
  summary: string;
  /** What the resident wrote. Always on the card, because the AI can be wrong. */
  text: string;
}

interface ShellProps extends CardProps {
  /** Used for styling: data-card-type="urgent" and so on. */
  type: string;
  title: string;
}

/** The parts every card shares, always in this order. */
export default function TicketCardShell({ summary, text, type, title }: ShellProps) {
  return (
    <section className="card" data-card-type={type}>
      <h2 className="card__title">{title}</h2>
      <div className="card__texts">
        <div>
          <h3 className="card__label">AI summary</h3>
          <p className="written">{summary}</p>
        </div>
        <div>
          <h3 className="card__label">What the resident wrote</h3>
          <p className="written">{text}</p>
        </div>
      </div>
    </section>
  );
}
