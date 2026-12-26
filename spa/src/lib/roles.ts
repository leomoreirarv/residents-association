import type { Role } from "../types";

export const ROLES: Role[] = ["resident", "chair_person", "treasurer", "secretary", "committee"];

/** Only decides what the page shows. The API checks the role again on every request. */
export function isCommittee(role: Role): boolean {
  return role !== "resident";
}
