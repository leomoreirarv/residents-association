import { describe, expect, it, vi } from "vitest";
import { createAuthClient } from "../../src/api/authClient";

const ana = { name: "ana", role: "committee" };

function clientFor(status: number, body: unknown = {}) {
  const fetchFn = vi.fn().mockResolvedValue(
    new Response(status === 204 ? null : JSON.stringify(body), { status }),
  );
  return { fetchFn, auth: createAuthClient({ fetchFn }) };
}

describe("auth client", () => {
  it("returns the user, or null when nobody is logged in", async () => {
    expect(await clientFor(200, ana).auth.me()).toEqual(ana);
    expect(await clientFor(401).auth.me()).toBeNull();
  });

  it.each([
    [500, {}],
    [200, { name: "ana", role: "king" }],
  ])("throws when the login cannot be checked (%i %j)", async (status, body) => {
    await expect(clientFor(status, body).auth.me()).rejects.toThrow();
  });

  it("posts the name and password", async () => {
    const { auth, fetchFn } = clientFor(200, ana);

    expect(await auth.logIn("ana", "secret")).toEqual(ana);

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("/login");
    expect(JSON.parse(init.body)).toEqual({ name: "ana", password: "secret" });
  });

  it.each([
    [401, "wrong"],
    [422, "wrong"],
    [429, "too_many"],
    [502, "unavailable"],
  ])("maps a login answer of %i to %s", async (status, kind) => {
    await expect(clientFor(status).auth.logIn("a", "b")).rejects.toMatchObject({ kind });
  });

  it("reports a network problem at login", async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(createAuthClient({ fetchFn }).logIn("a", "b")).rejects.toMatchObject({
      kind: "unavailable",
    });
  });

  it("logs out, and throws when that fails", async () => {
    await expect(clientFor(204).auth.logOut()).resolves.toBeUndefined();
    await expect(clientFor(500).auth.logOut()).rejects.toThrow();
  });
});
