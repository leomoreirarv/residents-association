import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import type { ApiClient } from "../src/api/ticketClient";
import type { User } from "../src/types";
import {
  fakeClient,
  handlerDetail,
  handlerTicket,
  senderDetail,
  senderTicket,
  typeAddress,
} from "./fakes";

const resident: User = { email: "ben@example.com", role: "resident", isAdmin: false };
const treasurer: User = { ...resident, role: "treasurer" };
const admin: User = { ...resident, isAdmin: true };

function setup(user: User, overrides: Partial<ApiClient> = {}) {
  const client = fakeClient({
    list: vi.fn().mockResolvedValue([senderTicket({ id: 12 })]),
    open: vi.fn().mockResolvedValue(senderDetail({ ticket: senderTicket({ id: 12 }) })),
    ...overrides,
  });
  const props = {
    client,
    onSessionEnded: vi.fn(),
    onUserChanged: vi.fn(),
    logOut: vi.fn(),
    logOutFailed: false,
  };
  render(<App {...props} user={user} />);
  return { ...props, user: userEvent.setup() };
}

const link = (name: string) => screen.getByRole("link", { name });
const title = (name: string | RegExp) => screen.findByRole("heading", { level: 1, name });

beforeEach(() => typeAddress("/"));

describe("addresses", () => {
  it.each([
    ["/", resident, "What do you want to tell the committee?"],
    ["/tickets", resident, "My tickets"],
    ["/tickets", treasurer, "Tickets for the Treasurer"],
    ["/tickets", admin, "All tickets"],
    ["/tickets/12", resident, "Ticket #12"],
    ["/my-tickets", treasurer, "My own tickets"],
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

    expect(await title(/^(All t|T)ickets/)).toBeVisible();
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

describe("the two designs", () => {
  const theme = () => document.documentElement.dataset.theme;
  const pages = () =>
    within(screen.getByRole("navigation", { name: "Pages" }))
      .getAllByRole("link")
      .map((item) => item.textContent);

  it("residents have the dark one, with two pages", async () => {
    setup(resident);
    expect(theme()).toBe("resident");
    expect(pages()).toEqual(["New ticket", "My tickets"]);
  });

  it.each([
    [treasurer, ["Tickets", "New ticket", "My own tickets"], "Treasurer"],
    [admin, ["All tickets", "New ticket", "My own tickets", "Members"], "Admin"],
    [
      { ...treasurer, isAdmin: true },
      ["All tickets", "New ticket", "My own tickets", "Members"],
      "Admin and Treasurer",
    ],
  ])("the committee has the light one, with a menu (%o)", async (user, links, role) => {
    const { logOut, user: person } = setup(user);
    await title(/ickets/);

    expect(theme()).toBe("committee");
    expect(pages()).toEqual(links);
    expect(screen.getByText(role)).toBeVisible();
    expect(screen.getByText("ben@example.com")).toBeVisible();
    await person.click(screen.getByRole("button", { name: "Log out" }));
    expect(logOut).toHaveBeenCalledOnce();
  });

  it("the committee sends and follows their own tickets in the dark one", async () => {
    const { user } = setup(treasurer);

    await user.click(link("My own tickets"));
    expect(theme()).toBe("resident");
    expect(pages()).toEqual(["New ticket", "My own tickets", "Committee tickets"]);
    await user.click(await screen.findByRole("link", { name: /Water everywhere/ }));

    expect(await screen.findByLabelText("Write a reply")).toBeVisible();
    expect(theme()).toBe("resident");
    expect(link("My own tickets")).toHaveAttribute("aria-current", "true");

    await user.click(link("Committee tickets"));
    expect(theme()).toBe("committee");
  });

  it("a typed address of their own ticket changes to the dark one, and loads once", async () => {
    typeAddress("/tickets/12");
    const { client } = setup(treasurer);
    expect(theme()).toBe("committee");

    expect(await screen.findByLabelText("Write a reply")).toBeVisible();
    expect(theme()).toBe("resident");
    expect(client.open).toHaveBeenCalledOnce();
  });

  it("the first link jumps over the menu, without a new address", async () => {
    const { user } = setup(treasurer);
    await title(/Tickets/);

    expect(screen.getAllByRole("link")[0]).toBe(link("Skip to content"));
    link("Skip to content").focus();
    await user.keyboard("{Enter}");

    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(window.location.hash).toBe("");
  });
});

describe("from the list to a ticket and back", () => {
  async function openWithFilters(overrides: Partial<ApiClient> = {}) {
    typeAddress("/tickets?status=new");
    const tools = setup(treasurer, {
      list: vi.fn().mockResolvedValue([handlerTicket(), handlerTicket({ id: 2, text: "Bench" })]),
      open: vi.fn().mockResolvedValue(handlerDetail()),
      ...overrides,
    });
    await tools.user.type(await screen.findByRole("searchbox"), "everywhere");
    await tools.user.click(screen.getByRole("link", { name: "Water leak." }));
    await screen.findByLabelText("Reply to the resident");
    return tools;
  }

  async function expectSameList() {
    expect(await screen.findByRole("searchbox")).toHaveValue("everywhere");
    expect(window.location.search).toBe("?status=new");
    expect(screen.getByRole("button", { name: /New$/ })).toHaveAttribute("aria-pressed", "true");
  }

  it("the link and the Back button keep the filters and the search", async () => {
    const { user } = await openWithFilters();

    await user.click(link("Back to tickets"));
    await expectSameList();

    act(() => window.history.back());
    await screen.findByLabelText("Reply to the resident");
    act(() => window.history.back());
    await expectSameList();
  });

  it("a reply that is not sent is still there, only on its own ticket", async () => {
    const reply = vi.fn().mockResolvedValue(handlerDetail());
    const { user } = await openWithFilters({ reply });
    const box = () => screen.findByLabelText("Reply to the resident");
    await user.type(await box(), "Not ready");

    await user.click(link("Tickets"));
    await user.click((await screen.findAllByRole("link", { name: "Water leak." }))[1]);
    expect(window.location.pathname).toBe("/tickets/2");
    expect(await box()).toHaveValue("");

    act(() => window.history.go(-2));
    await waitFor(() => expect(window.location.pathname).toBe("/tickets/1"));
    await waitFor(async () => expect(await box()).toHaveValue("Not ready"));

    await user.click(screen.getByRole("button", { name: "Send reply" }));
    expect(reply).toHaveBeenCalledWith(1, "Not ready");
    await user.click(link("Back to tickets"));
    await user.click((await screen.findAllByRole("link", { name: "Water leak." }))[0]);
    expect(await box()).toHaveValue("");
  });

  it("a slow answer does not pull the person off another page", async () => {
    let answer = (_: null): void => undefined;
    const change = vi.fn(() => new Promise<null>((resolve) => (answer = resolve)));
    const { user } = await openWithFilters({ change });
    await user.type(screen.getByLabelText("Reply to the resident"), "Given up");
    await user.selectOptions(screen.getByLabelText("Responsible"), "Secretary");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await user.click(screen.getByRole("button", { name: "Save without my reply" }));

    await user.click(link("New ticket"));
    await act(async () => answer(null));

    expect(window.location.pathname).toBe("/");
    expect(await title(/What do you want/)).toBeVisible();
    act(() => window.history.back());
    expect(await screen.findByLabelText("Reply to the resident")).toHaveValue("");
  });

  it("the menu starts a new list", async () => {
    const { user } = await openWithFilters();

    await user.click(link("Tickets"));

    expect(await screen.findByRole("searchbox")).toHaveValue("");
    expect(window.location.search).toBe("");
  });

  it("after sending a ticket on, the list says so once", async () => {
    const { user } = await openWithFilters({ change: vi.fn().mockResolvedValue(null) });
    const message = "Ticket #1 sent to the Secretary. It is no longer in your list.";

    await user.selectOptions(screen.getByLabelText("Responsible"), "Secretary");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText(message)).toHaveAttribute("role", "status");
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    await expectSameList();

    await user.click(link("Tickets"));
    await screen.findByRole("searchbox");
    expect(screen.queryByText(message)).not.toBeInTheDocument();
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
