import type { Responsible, Role, User } from "../types";

/** In the order that the Members page shows them. */
export const ROLES: Role[] = ["chair_person", "treasurer", "secretary", "resident"];

/** The roles that a ticket can be sent to. */
export const RESPONSIBLES: Responsible[] = ["chair_person", "treasurer", "secretary"];

/** Works on tickets of other people. Only decides what the page shows: the API has the rules. */
export function handlesTickets(user: User): boolean {
  return user.isAdmin || user.role !== "resident";
}

/** Reads a person from an answer of the API. null when the shape is not right. */
export function toUser(body: unknown): User | null {
  const { email, role: value, is_admin: isAdmin } = (body ?? {}) as Record<string, unknown>;
  const role = ROLES.find((item) => item === value);
  if (typeof email !== "string" || typeof isAdmin !== "boolean" || !role) return null;
  return { email, role, isAdmin };
}
