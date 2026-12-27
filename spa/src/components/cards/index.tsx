import type { ComponentType } from "react";
import type { CardType, TicketResult } from "../../types";
import ComplaintCard from "./ComplaintCard";
import FallbackCard from "./FallbackCard";
import GeneralCard from "./GeneralCard";
import QuestionCard from "./QuestionCard";
import TicketCardShell, { type CardProps } from "./TicketCardShell";
import UrgentCard from "./UrgentCard";

/**
 * The menu of cards. The model only picks a key (card_type). It never builds a card.
 * To add a card: add the type in types.ts and ticketClient.ts, then add a line here.
 */
export const cardComponents: Record<CardType, ComponentType<CardProps>> = {
  urgent: UrgentCard,
  question: QuestionCard,
  complaint: ComplaintCard,
  general: GeneralCard,
};

type TicketCardProps = Omit<CardProps, "result"> & { result: TicketResult | null };

/** Picks the card for the result. An unknown card_type shows the fallback card. */
export function TicketCard({ result, responsible }: TicketCardProps) {
  if (!result) {
    return (
      <TicketCardShell result={null} responsible={responsible} type="none" title="Not sorted" />
    );
  }
  const Card = Object.hasOwn(cardComponents, result.cardType)
    ? cardComponents[result.cardType]
    : FallbackCard;
  return <Card result={result} responsible={responsible} />;
}
