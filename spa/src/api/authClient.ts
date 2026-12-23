export type Role = "resident" | "committee";

export interface User {
  name: string;
  role: Role;
}

export type LoginErrorKind = "wrong" | "too_many" | "unavailable";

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
  /** Throws LoginError. */
  logIn(name: string, password: string): Promise<User>;
  logOut(): Promise<void>;
}

interface Options {
  fetchFn?: typeof fetch;
}

function toUser(body: unknown): User | null {
  const { name, role } = (body ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || (role !== "resident" && role !== "committee")) return null;
  return { name, role };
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

    async logIn(name, password) {
      const response = await doFetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, password }),
      }).catch(() => null);

      // 422: the API refuses a name or password that is far too long.
      if (response?.status === 401 || response?.status === 422) throw new LoginError("wrong");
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
