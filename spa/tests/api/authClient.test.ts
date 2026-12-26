import { describe, expect, it, vi } from "vitest";
import { createAuthClient } from "../../src/api/authClient";

const wireAna = { email: "ana@example.com", role: "secretary", is_admin: true };
const ana = { email: "ana@example.com", role: "secretary", isAdmin: true };

function clientFor(status: number, body: unknown = {}) {
  const fetchFn = vi.fn().mockResolvedValue(
    new Response(status === 204 ? null : JSON.stringify(body), { status }),
  );
  return { fetchFn, auth: createAuthClient({ fetchFn }) };
}

describe("auth client", () => {
  it("returns the user, or null when nobody is logged in", async () => {
    expect(await clientFor(200, wireAna).auth.me()).toEqual(ana);
    expect(await clientFor(401).auth.me()).toBeNull();
  });

  it.each([
    [500, {}],
    [200, { email: "ana@example.com", role: "king", is_admin: false }],
    [200, { email: "ana@example.com", role: "secretary" }],
  ])("throws when the login cannot be checked (%i %j)", async (status, body) => {
    await expect(clientFor(status, body).auth.me()).rejects.toThrow();
  });

  it("posts Google's token", async () => {
    const { auth, fetchFn } = clientFor(200, wireAna);

    expect(await auth.logIn("google-token")).toEqual(ana);

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("/login");
    expect(JSON.parse(init.body)).toEqual({ credential: "google-token" });
  });

  it.each([
    [401, "refused"],
    [403, "not_approved"],
    [429, "too_many"],
    [503, "unavailable"],
  ])("maps a login answer of %i to %s", async (status, kind) => {
    await expect(clientFor(status).auth.logIn("x")).rejects.toMatchObject({ kind });
  });

  it("reports a network problem at login", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(createAuthClient({ fetchFn }).logIn("x")).rejects.toMatchObject({
      kind: "unavailable",
    });
  });

  it("loads the Google client ID", async () => {
    const { auth } = clientFor(200, { google_client_id: "id-1" });

    expect(await auth.googleClientId()).toBe("id-1");
    await expect(clientFor(502).auth.googleClientId()).rejects.toThrow();
    await expect(clientFor(200, {}).auth.googleClientId()).rejects.toThrow();
  });

  it("logs out, and throws when that fails", async () => {
    await expect(clientFor(204).auth.logOut()).resolves.toBeUndefined();
    await expect(clientFor(500).auth.logOut()).rejects.toThrow();
  });
});
