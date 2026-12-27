import type { CardType, Priority, Responsible, Role, Sentiment, TicketStatus } from "../types";

const priorities: Record<Priority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const sentiments: Record<Sentiment, string> = {
  low: "Negative",
  normal: "Neutral",
  high: "Positive",
};

const responsibles: Record<Responsible, string> = {
  chair_person: "Chairperson",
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

const keys = <T extends string>(labels: Record<T, string>): T[] => Object.keys(labels) as T[];

/** Every value that exists, in the order that a filter shows them. */
export const PRIORITIES = keys(priorities);
export const SENTIMENTS = keys(sentiments);
export const CARD_TYPES = keys(cardTypes);
export const STATUSES = keys(statuses);

export const priorityLabel = (value: Priority): string => priorities[value];
export const sentimentLabel = (value: Sentiment): string => sentiments[value];
export const responsibleLabel = (value: Responsible): string => responsibles[value];
export const cardTypeLabel = (value: CardType): string => cardTypes[value];
export const roleLabel = (value: Role): string => roles[value];
export const statusLabel = (value: TicketStatus): string => statuses[value];

const thisYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const otherYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "27 Dec, 09:12", or "27 Dec 2025" from another year. */
export function timeLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  return (date.getFullYear() === now.getFullYear() ? thisYear : otherYear).format(date);
}

const PREVIEW_LENGTH = 140;

/** The start of a text, for a list. */
export function preview(text: string): string {
  // Not text.slice: that can cut an emoji in half.
  const characters = [...text];
  if (characters.length <= PREVIEW_LENGTH) return text;
  return `${characters.slice(0, PREVIEW_LENGTH).join("").trimEnd()}…`;
}
