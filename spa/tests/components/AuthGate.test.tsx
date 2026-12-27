import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { LoginError, type AuthClient } from "../../src/api/authClient";
import type { RenderGoogleButton } from "../../src/api/googleButton";
import AuthGate, { type Session } from "../../src/components/AuthGate";
import type { User } from "../../src/types";
import { typeAddress } from "../fakes";

const ana: User = { email: "ana@example.com", role: "resident", isAdmin: false };
const ben: User = { email: "ben@example.com", role: "resident", isAdmin: false };

/** Stands in for Google's button. A click logs in at once, like a real one after the popup. */
const fakeButton: RenderGoogleButton = async (parent, clientId, onCredential) => {
  const button = document.createElement("button");
  button.textContent = "Sign in with Google";
  button.onclick = () => onCredential(`token for ${clientId}`);
  parent.replaceChildren(button);
};

/** Stands in for the app. The counter shows if its state was kept. */
function FakeApp({ user, onSessionEnded, onUserChanged, logOut, logOutFailed }: Session) {
  const [count, setCount] = useState(0);
  return (
    <>
      <h1 tabIndex={-1}>App</h1>
      <button onClick={() => setCount(count + 1)}>Count {count}</button>
      <button onClick={onSessionEnded}>End session</button>
      <button onClick={onUserChanged}>Role: {user.role}</button>
      <button onClick={logOut}>Log out</button>
      {logOutFailed && <p role="alert">Log out failed</p>}
    </>
  );
}

function setup(overrides: Partial<AuthClient> = {}, renderButton = fakeButton) {
  const auth: AuthClient = {
    me: vi.fn().mockResolvedValue(null),
    googleClientId: vi.fn().mockResolvedValue("id-1"),
    logIn: vi.fn().mockResolvedValue(ana),
    logOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  render(
    <AuthGate auth={auth} renderButton={renderButton}>
      {(session) => <FakeApp {...session} />}
    </AuthGate>,
  );
  return { auth, user: userEvent.setup() };
}

async function logIn(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "Sign in with Google" }));
}

describe("AuthGate", () => {
  it("shows the app after a login", async () => {
    const { auth, user } = setup();

    expect(await screen.findByRole("heading", { name: "Log in" })).not.toHaveFocus();
    await logIn(user);

    expect(auth.logIn).toHaveBeenCalledWith("token for id-1");
    expect(await screen.findByRole("button", { name: "Count 0" })).toBeVisible();
    expect(screen.queryByText("Sign in with Google")).not.toBeInTheDocument();
  });

  it("skips the login page when the cookie is still valid", async () => {
    setup({ me: vi.fn().mockResolvedValue(ana) });

    expect(await screen.findByRole("button", { name: "Count 0" })).toBeVisible();
  });

  it.each([
    [new LoginError("refused"), "was not accepted"],
    [new LoginError("not_approved"), "not on the list"],
    [new LoginError("too_many"), "Too many attempts"],
    [new Error("boom"), "Cannot log in right now"],
  ])("explains a failed login: %s", async (error, message) => {
    const { user } = setup({ logIn: vi.fn().mockRejectedValue(error) });

    await logIn(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  });

  it("keeps the work when the same person logs in again", async () => {
    const { user } = setup({ me: vi.fn().mockResolvedValue(ana) });
    await user.click(await screen.findByRole("button", { name: "Count 0" }));

    await user.click(screen.getByRole("button", { name: "End session" }));
    expect(screen.getByText("Please log in again to continue.")).toBeVisible();
    expect(screen.getByText("Count 1")).not.toBeVisible();
    const title = screen.getByRole("heading", { name: "Log in" });
    expect(title).toHaveFocus();
    expect(title).toHaveAccessibleDescription("Please log in again to continue.");
    await logIn(user);

    expect(await screen.findByRole("button", { name: "Count 1" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "App" })).toHaveFocus();
  });

  it("shows the login in the dark design, and then the design from before", async () => {
    const { user } = setup({ me: vi.fn().mockResolvedValue(ana) });
    await screen.findByRole("button", { name: "Count 0" });
    const { dataset } = document.documentElement;
    dataset.theme = "committee";

    await user.click(screen.getByRole("button", { name: "End session" }));
    expect(dataset.theme).toBe("resident");
    await logIn(user);

    expect(dataset.theme).toBe("committee");
  });

  it("does not show the work to a different person", async () => {
    const { user } = setup({
      me: vi.fn().mockResolvedValue(ana),
      logIn: vi.fn().mockResolvedValue(ben),
    });
    await user.click(await screen.findByRole("button", { name: "Count 0" }));
    await user.click(screen.getByRole("button", { name: "End session" }));

    await logIn(user);

    expect(await screen.findByRole("button", { name: "Count 0" })).toBeVisible();
  });

  it("learns about a new role and keeps the app", async () => {
    const me = vi.fn().mockResolvedValueOnce(ana).mockResolvedValue({ ...ana, role: "treasurer" });
    const { user } = setup({ me });
    await user.click(await screen.findByRole("button", { name: "Count 0" }));

    await user.click(screen.getByRole("button", { name: "Role: resident" }));

    expect(await screen.findByRole("button", { name: "Role: treasurer" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Count 1" })).toBeVisible();
  });

  it("goes back to the login page after a log out", async () => {
    const { user } = setup({ me: vi.fn().mockResolvedValue(ana) });

    await user.click(await screen.findByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("button", { name: "Sign in with Google" })).toBeVisible();
  });

  it("opens a link after the login, and starts over after a log out", async () => {
    typeAddress("/tickets/12");
    const { user } = setup();

    await logIn(user);
    await screen.findByRole("button", { name: "Count 0" });
    expect(window.location.pathname).toBe("/tickets/12");

    await user.click(screen.getByRole("button", { name: "Log out" }));
    await screen.findByRole("button", { name: "Sign in with Google" });
    expect(window.location.pathname).toBe("/");
    expect(document.title).toBe("Log in, Residents Association");
    expect(screen.getByRole("heading", { name: "Log in" })).toHaveFocus();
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

  it("says so when the Google button cannot be loaded", async () => {
    setup({}, vi.fn().mockRejectedValue(new Error("blocked")));

    expect(await screen.findByRole("alert")).toHaveTextContent("button could not be loaded");
  });
});
