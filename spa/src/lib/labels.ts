import type { CardType, Priority, Responsible, Sentiment } from "../types";

const priorities: Record<Priority, string> = {
  high: "High priority",
  medium: "Medium priority",
  low: "Low priority",
};

const sentiments: Record<Sentiment, string> = {
  low: "Negative",
  normal: "Neutral",
  high: "Positive",
};

const responsibles: Record<Responsible, string> = {
  chair_person: "Chair person",
  treasurer: "Treasurer",
  secretary: "Secretary",
};

const cardTypes: Record<CardType, string> = {
  urgent: "Urgent",
  question: "Question",
  complaint: "Complaint",
  general: "General",
};

export const priorityLabel = (value: Priority): string => priorities[value];
export const sentimentLabel = (value: Sentiment): string => sentiments[value];
export const responsibleLabel = (value: Responsible): string => responsibles[value];
export const cardTypeLabel = (value: CardType): string => cardTypes[value];
