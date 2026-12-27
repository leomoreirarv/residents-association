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

export type Role = "resident" | "chair_person" | "treasurer" | "secretary";

export interface User {
  email: string;
  role: Role;
  /** Sees every ticket and the Members page. Separate from the role. */
  isAdmin: boolean;
}

/** A ticket starts as "new". The committee picks the others. */
export type TicketStatus =
  | "new"
  | "under_review"
  | "acting"
  | "postponed"
  | "rejected"
  | "closed";

export interface SavedTicket {
  id: number;
  status: TicketStatus;
  text: string;
  /** Email address of the person who sent it. */
  createdBy: string;
  /** Sent by the person who is logged in. */
  mine: boolean;
  /** Decided by the API, for the person who is logged in. */
  canChangeStatus: boolean;
  createdAt: string;
  updatedAt: string;
  result: TicketResult;
}

export interface Message {
  /** null when the reader only sent the ticket, and the message is from somebody else. */
  author: string | null;
  authorRole: Role;
  /** Written with the admin permission: show "Admin", not the role. */
  asAdmin: boolean;
  mine: boolean;
  text: string;
  createdAt: string;
}

export interface TicketDetail {
  ticket: SavedTicket;
  messages: Message[];
}
