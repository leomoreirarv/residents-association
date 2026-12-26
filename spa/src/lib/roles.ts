import type { Role, User } from "../types";

/** In the order that the Members page shows them. */
export const ROLES: Role[] = ["chair_person", "treasurer", "secretary", "resident"];

/** Only decides what the page shows. The API checks the role again on every request. */
export function isCommittee(role: Role): boolean {
  return role !== "resident";
}

/** Reads a person from an answer of the API. null when the shape is not right. */
export function toUser(body: unknown): User | null {
  const { email, role: value, is_admin: isAdmin } = (body ?? {}) as Record<string, unknown>;
  const role = ROLES.find((item) => item === value);
  if (typeof email !== "string" || typeof isAdmin !== "boolean" || !role) return null;
  return { email, role, isAdmin };
}
