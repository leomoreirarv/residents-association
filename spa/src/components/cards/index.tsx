import type { ComponentType } from "react";
import type { CardType, HandlerTicket } from "../../types";
import ComplaintCard from "./ComplaintCard";
import GeneralCard from "./GeneralCard";
import QuestionCard from "./QuestionCard";
import TicketCardShell, { type CardProps } from "./TicketCardShell";
import UrgentCard from "./UrgentCard";

/**
 * The menu of cards. The model only picks a key (card_type). It never builds a card.
 * To add a card: add the type in types.ts and labels.ts, then add a line here.
 */
export const cardComponents: Record<CardType, ComponentType<CardProps>> = {
  urgent: UrgentCard,
  question: QuestionCard,
  complaint: ComplaintCard,
  general: GeneralCard,
};

/** Picks the card for the ticket. The API client lets no unknown card_type through. */
export function TicketCard({ ticket }: { ticket: HandlerTicket }) {
  const { result, responsible, text } = ticket;
  if (!result) {
    return (
      <TicketCardShell
        type="none"
        title={responsible ? "Not sorted" : "Not sorted: choose who is responsible"}
        summary="The AI has not sorted this ticket."
        text={text}
      />
    );
  }
  const Card = cardComponents[result.cardType];
  return <Card summary={result.summary} text={text} />;
}
