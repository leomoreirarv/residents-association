import type { CardType, Priority, Responsible, Role, Sentiment, TicketStatus } from "../types";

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

const roles: Record<Role, string> = {
  resident: "Resident",
  committee: "Committee",
  ...responsibles,
};

const statuses: Record<TicketStatus, string> = {
  new: "New",
  under_review: "Under review",
  acting: "Acting",
  postponed: "Postponed",
  rejected: "Rejected",
  closed: "Closed",
};

export const priorityLabel = (value: Priority): string => priorities[value];
export const sentimentLabel = (value: Sentiment): string => sentiments[value];
export const responsibleLabel = (value: Responsible): string => responsibles[value];
export const cardTypeLabel = (value: CardType): string => cardTypes[value];
export const roleLabel = (value: Role): string => roles[value];
export const statusLabel = (value: TicketStatus): string => statuses[value];

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });
export const dateLabel = (iso: string): string => dateFormat.format(new Date(iso));
