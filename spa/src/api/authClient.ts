import { ROLES } from "../lib/roles";
import type { Role } from "../types";

export interface User {
  email: string;
  role: Role;
}

export type LoginErrorKind = "refused" | "not_approved" | "too_many" | "unavailable";

export class LoginError extends Error {
  readonly kind: LoginErrorKind;

  constructor(kind: LoginErrorKind) {
    super(`Login failed: ${kind}`);
    this.name = "LoginError";
    this.kind = kind;
  }
}

/** Port: who is logged in. The token itself is in a cookie that JavaScript cannot read. */
export interface AuthClient {
  /** null means nobody is logged in. */
  me(): Promise<User | null>;
  /** The ID of our app at Google. It is public. */
  googleClientId(): Promise<string>;
  /** Swaps the token from Google's button for our own login cookie. Throws LoginError. */
  logIn(credential: string): Promise<User>;
  logOut(): Promise<void>;
}

interface Options {
  fetchFn?: typeof fetch;
}

function toUser(body: unknown): User | null {
  const { email, role: value } = (body ?? {}) as Record<string, unknown>;
  const role = ROLES.find((item) => item === value);
  if (typeof email !== "string" || !role) return null;
  return { email, role };
}

export function createAuthClient({ fetchFn }: Options = {}): AuthClient {
  const doFetch: typeof fetch = fetchFn ?? ((input, init) => fetch(input, init));

  return {
    async me() {
      const response = await doFetch("/me");
      if (response.status === 401) return null;
      const user = response.ok ? toUser(await response.json().catch(() => null)) : null;
      if (!user) throw new Error(`Cannot check the login (status ${response.status}).`);
      return user;
    },

    async googleClientId() {
      const response = await doFetch("/config");
      const body = (await response.json().catch(() => null)) as {
        google_client_id?: unknown;
      } | null;
      if (!response.ok || typeof body?.google_client_id !== "string") {
        throw new Error(`Cannot load the login settings (status ${response.status}).`);
      }
      return body.google_client_id;
    },

    async logIn(credential) {
      const response = await doFetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      }).catch(() => null);

      if (response?.status === 401) throw new LoginError("refused");
      if (response?.status === 403) throw new LoginError("not_approved");
      if (response?.status === 429) throw new LoginError("too_many");
      const user = response?.ok ? toUser(await response.json().catch(() => null)) : null;
      if (!user) throw new LoginError("unavailable");
      return user;
    },

    async logOut() {
      const response = await doFetch("/logout", { method: "POST" });
      if (!response.ok) throw new Error(`Log out failed (status ${response.status}).`);
    },
  };
}
