export type Priority = "high" | "medium" | "low";
export type Responsible = "chair_person" | "treasurer" | "secretary";
/** Tone of the resident: low is negative, normal is neutral, high is positive. */
export type Sentiment = "low" | "normal" | "high";
/** Which card the UI shows. The model picks one value from this fixed menu. */
export type CardType = "urgent" | "question" | "complaint" | "general";

/** What the model says about a ticket. */
export interface TicketResult {
  priority: Priority;
  summary: string;
  sentiment: Sentiment;
  cardType: CardType;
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

/** What the committee can change on a ticket. A missing value stays as it is. */
export interface TicketChange {
  status?: TicketStatus;
  responsible?: Responsible;
}

/** The answer to a new ticket. The page shows the message as it is. */
export interface Receipt {
  id: number;
  message: string;
}

interface AnyTicket {
  id: number;
  status: TicketStatus;
  text: string;
  createdAt: string;
  /** The last status or reply. */
  updatedAt: string;
}

/** What the API sends to the person who wrote the ticket: nothing from the model. */
export interface SenderTicket extends AnyTicket {
  view: "sender";
}

/** What the API sends to the people who handle the ticket. */
export interface HandlerTicket extends AnyTicket {
  view: "handler";
  /** Email address of the person who sent it. */
  createdBy: string;
  /** Sent by the person who is logged in. */
  mine: boolean;
  /** Decided by the API, for the person who is logged in. */
  canChangeStatus: boolean;
  canForward: boolean;
  /** null while nobody has sorted the ticket. */
  responsible: Responsible | null;
  /** null when the model has not sorted it, or could not. */
  result: TicketResult | null;
}

export type SavedTicket = SenderTicket | HandlerTicket;

export type SenderAuthor = "you" | "committee";

export interface SenderDetail {
  view: "sender";
  ticket: SenderTicket;
  messages: { by: SenderAuthor; text: string; createdAt: string }[];
  changes: { by: SenderAuthor; status: TicketStatus; createdAt: string }[];
}

export interface HandlerMessage {
  /** asAdmin: show "Admin", not the role. */
  author: { email: string; role: Role; asAdmin: boolean };
  mine: boolean;
  text: string;
  createdAt: string;
}

/** A new status, or sent to another role. */
export type HandlerChange = Pick<HandlerMessage, "author" | "mine" | "createdAt"> &
  ({ kind: "status"; value: TicketStatus } | { kind: "responsible"; value: Responsible });

export interface HandlerDetail {
  view: "handler";
  ticket: HandlerTicket;
  messages: HandlerMessage[];
  changes: HandlerChange[];
}

export type TicketDetail = SenderDetail | HandlerDetail;
