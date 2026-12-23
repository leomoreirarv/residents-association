import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { LoginError, type AuthClient, type User } from "../../src/api/authClient";
import AuthGate from "../../src/components/AuthGate";

const ana: User = { name: "ana", role: "resident" };
const ben: User = { name: "ben", role: "resident" };

/** Stands in for the app. The counter shows if its state was kept. */
function FakeApp({ onSessionEnded }: { onSessionEnded: () => void }) {
  const [count, setCount] = useState(0);
  return (
    <>
      <button onClick={() => setCount(count + 1)}>Count {count}</button>
      <button onClick={onSessionEnded}>End session</button>
    </>
  );
}

function setup(overrides: Partial<AuthClient> = {}) {
  const auth: AuthClient = {
    me: vi.fn().mockResolvedValue(null),
    logIn: vi.fn().mockResolvedValue(ana),
    logOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(<AuthGate auth={auth}>{(end) => <FakeApp onSessionEnded={end} />}</AuthGate>);
  return { auth, user: userEvent.setup() };
}

async function logIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Name"), "ana");
  await user.type(screen.getByLabelText("Password"), "secret");
  await user.click(screen.getByRole("button", { name: "Log in" }));
}

describe("AuthGate", () => {
  it("shows the app after a login", async () => {
    const { auth, user } = setup();

    await logIn(user);

    expect(auth.logIn).toHaveBeenCalledWith("ana", "secret");
    expect(await screen.findByRole("button", { name: "Count 0" })).toBeVisible();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("skips the form when the cookie is still valid", async () => {
    setup({ me: vi.fn().mockResolvedValue(ana) });

    expect(await screen.findByRole("button", { name: "Count 0" })).toBeVisible();
  });

  it.each([
    [new LoginError("wrong"), "Wrong name or password."],
    [new LoginError("too_many"), "Too many attempts"],
    [new Error("boom"), "Cannot log in right now"],
  ])("explains a failed login: %s", async (error, message) => {
    const { user } = setup({ logIn: vi.fn().mockRejectedValue(error) });

    await logIn(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
  });

  it("keeps the conversation when the same person logs in again", async () => {
    const { user } = setup({ me: vi.fn().mockResolvedValue(ana) });
    await user.click(await screen.findByRole("button", { name: "Count 0" }));

    await user.click(screen.getByRole("button", { name: "End session" }));
    expect(screen.getByText("Please log in again to continue.")).toBeVisible();
    expect(screen.getByText("Count 1")).not.toBeVisible();
    await logIn(user);

    expect(await screen.findByRole("button", { name: "Count 1" })).toBeVisible();
  });

  it("does not show the conversation to a different person", async () => {
    const { user } = setup({
      me: vi.fn().mockResolvedValue(ana),
      logIn: vi.fn().mockResolvedValue(ben),
    });
    await user.click(await screen.findByRole("button", { name: "Count 0" }));
    await user.click(screen.getByRole("button", { name: "End session" }));

    await logIn(user);

    expect(await screen.findByRole("button", { name: "Count 0" })).toBeVisible();
  });

  it("goes back to the form after a log out", async () => {
    const { user } = setup({ me: vi.fn().mockResolvedValue(ana) });

    await user.click(await screen.findByRole("button", { name: "Log out" }));

    expect(await screen.findByLabelText("Password")).toBeVisible();
  });

  it("says so when the log out failed", async () => {
    const logOut = vi.fn().mockRejectedValue(new Error("x"));
    const { user } = setup({ me: vi.fn().mockResolvedValue(ana), logOut });

    await user.click(await screen.findByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Log out failed");
    expect(screen.getByRole("button", { name: "Count 0" })).toBeVisible();
  });

  it("shows an error when the server cannot be reached", async () => {
    setup({ me: vi.fn().mockRejectedValue(new Error("x")) });

    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server");
  });
});
