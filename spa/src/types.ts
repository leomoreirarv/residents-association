export type Priority = "high" | "medium" | "low";
export type Responsible = "chair_person" | "treasurer" | "secretary";
/** Tone of the resident: low is negative, normal is neutral, high is positive. */
export type Sentiment = "low" | "normal" | "high";
/** Which card the UI shows. The model picks one value from this fixed menu. */
export type CardType = "urgent" | "question" | "complaint" | "general";

export interface TicketResult {
  priority: Priority;
  summary: string;
  responsible: Responsible;
  sentiment: Sentiment;
  cardType: CardType;
  reply: string;
}
