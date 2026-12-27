import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import type { ApiClient } from "../src/api/ticketClient";
import type { User } from "../src/types";
import { fakeClient, handlerTicket, senderDetail, senderTicket, typeAddress } from "./fakes";

const resident: User = { email: "ben@example.com", role: "resident", isAdmin: false };
const treasurer: User = { ...resident, role: "treasurer" };
const admin: User = { ...resident, isAdmin: true };

function setup(user: User, overrides: Partial<ApiClient> = {}) {
  const client = fakeClient({
    list: vi.fn().mockResolvedValue([senderTicket({ id: 12 })]),
    open: vi.fn().mockResolvedValue(senderDetail({ ticket: senderTicket({ id: 12 }) })),
    ...overrides,
  });
  const props = { client, onSessionEnded: vi.fn(), onUserChanged: vi.fn() };
  render(<App {...props} user={user} />);
  return { client, user: userEvent.setup() };
}

const link = (name: string) => screen.getByRole("link", { name });
const title = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });

beforeEach(() => typeAddress("/"));

describe("addresses", () => {
  it.each([
    ["/", resident, "What do you want to tell the committee?"],
    ["/tickets", resident, "My tickets"],
    ["/tickets", treasurer, "Tickets"],
    ["/tickets", admin, "All tickets"],
    ["/tickets/12", resident, "Ticket #12"],
    ["/people", admin, "Members"],
    ["/people", treasurer, "Page not found"],
    ["/people", resident, "Page not found"],
    ["/tickets/abc", resident, "Page not found"],
    ["/tickets/0", resident, "Page not found"],
    ["/else", resident, "Page not found"],
  ])("a typed %s opens its page (%o)", async (path, user, heading) => {
    typeAddress(path);
    setup(user);

    expect(await title(heading)).toBeVisible();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(window.location.pathname).toBe(path);
  });

  it("follows links, and Back returns", async () => {
    const { user } = setup(resident);

    await user.click(link("My tickets"));
    await user.click(await screen.findByRole("link", { name: /Water everywhere/ }));

    expect(await title("Ticket #12")).toHaveFocus();
    expect(window.location.pathname).toBe("/tickets/12");
    expect(document.title).toBe("Ticket #12, Residents Association");
    expect(link("My tickets")).toHaveAttribute("aria-current", "true");

    act(() => window.history.back());
    expect(await title("My tickets")).toHaveFocus();
    expect(link("My tickets")).toHaveAttribute("aria-current", "page");
  });

  it("leaves a click with a key to the browser", async () => {
    setup(resident);
    const event = new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true });
    // jsdom cannot open a tab, and says so when nothing stops the click.
    window.addEventListener("click", (e) => e.preventDefault(), { once: true });

    act(() => void link("My tickets").dispatchEvent(event));

    expect(window.location.pathname).toBe("/");
    expect(link("My tickets")).toHaveAttribute("href", "/tickets");
  });

  it.each([treasurer, admin])("the committee starts on its tickets (%o)", async (user) => {
    const { client } = setup(user, { list: vi.fn().mockResolvedValue([handlerTicket()]) });

    expect(await title(/ickets$/)).toBeVisible();
    expect(window.location.pathname).toBe("/tickets");
    expect(client.list).toHaveBeenCalledOnce();
  });

  it("the committee can still open the form", async () => {
    const { user } = setup(treasurer);

    await user.click(link("New ticket"));

    expect(await title(/What do you want/)).toBeVisible();
    expect(window.location.pathname).toBe("/");
  });

  it("shows the link to the members only to an admin", () => {
    setup(treasurer);

    expect(screen.queryByRole("link", { name: "Members" })).not.toBeInTheDocument();
  });
});

describe("a new ticket", () => {
  const box = () => screen.getByRole("textbox", { name: "What do you want to tell the committee?" });

  it("goes from the form to the answer of the API to the ticket, and back to a new form", async () => {
    const submit = vi.fn().mockResolvedValue({ id: 12, message: "Thank you, number 12." });
    const { user } = setup(resident, { submit });

    await user.type(box(), "Water{Enter}everywhere!");
    expect(submit).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Send ticket" }));

    expect(submit).toHaveBeenCalledWith("Water\neverywhere!");
    expect(await title("Thank you, number 12.")).toHaveFocus();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    await user.click(link("New ticket"));
    expect(box()).toHaveValue("");
    expect(screen.queryByText("Thank you, number 12.")).not.toBeInTheDocument();
  });

  it("the answer has a link to the ticket", async () => {
    const submit = vi.fn().mockResolvedValue({ id: 12, message: "Thank you." });
    const { user } = setup(resident, { submit });
    await user.type(box(), "Water");
    await user.click(screen.getByRole("button", { name: "Send ticket" }));

    await user.click(await screen.findByRole("link", { name: "Follow ticket #12" }));

    expect(await title("Ticket #12")).toBeVisible();
  });

  it("keeps an unfinished text while looking at the tickets", async () => {
    const { user } = setup(resident);
    await user.type(box(), "Not ready");

    await user.click(link("My tickets"));
    await waitFor(() => expect(screen.queryByRole("textbox")).not.toBeInTheDocument());
    await user.click(link("New ticket"));

    expect(box()).toHaveValue("Not ready");
  });
});
