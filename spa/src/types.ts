export type Priority = "high" | "medium" | "low";
export type Responsible = "chair_person" | "treasurer" | "secretary";
/** Tone of the resident: low is negative, normal is neutral, high is positive. */
export type Sentiment = "low" | "normal" | "high";

export interface TicketResult {
  priority: Priority;
  summary: string;
  responsible: Responsible;
  sentiment: Sentiment;
  reply: string;
}
