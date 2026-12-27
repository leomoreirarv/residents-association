import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CommitteeTicketsPage from "../../../src/components/committee/CommitteeTicketsPage";
import { useAddress } from "../../../src/lib/router";
import type { SavedTicket, User } from "../../../src/types";
import { fakeClient, handlerTicket, senderTicket, typeAddress } from "../../fakes";

const admin: User = { email: "sam@example.com", role: "resident", isAdmin: true };
const treasurer: User = { ...admin, role: "treasurer", isAdmin: false };

/** Does the part of App. */
function Page({ tickets, user }: { tickets: SavedTicket[]; user: User }) {
  const [client] = useState(() => fakeClient({ list: vi.fn().mockResolvedValue(tickets) }));
  const [search, setSearch] = useState("");
  return (
    <CommitteeTicketsPage
      client={client}
      user={user}
      query={useAddress().query}
      search={search}
      onSearch={setSearch}
      onSessionEnded={vi.fn()}
    />
  );
}

async function setup(tickets: SavedTicket[], user: User = admin) {
  render(<Page tickets={tickets} user={user} />);
  await screen.findByRole("group", { name: "Status" });
  return userEvent.setup();
}

const ids = () =>
  screen
    .getAllByRole("link")
    .map((link) => Number(link.getAttribute("href")!.replace("/tickets/", "")));
const count = (name: string) => screen.getByRole("button", { name });
const many = (length: number) =>
  Array.from({ length }, (_, index) => handlerTicket({ id: length - index }));

beforeEach(() => typeAddress("/tickets"));

describe("the table", () => {
  it("shows the open tickets, with one link in each row", async () => {
    await setup([handlerTicket({ id: 3 }), handlerTicket({ id: 2, status: "closed" })]);

    const table = screen.getByRole("table", { name: "Tickets" });
    expect(within(table).getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "No. ",
      "Summary ",
      "Type ",
      "Priority ",
      "Status ",
      "Responsible ",
      "Resident ",
      "Received ▼",
      "Last change ",
    ]);
    expect(within(table).getByRole("link")).toHaveTextContent("Water leak.");
    expect(within(table).getByRole("link")).toHaveAttribute("href", "/tickets/3");
    const cells = within(table).getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells.slice(0, 7)).toEqual([
      "No. 3",
      "Water leak.",
      "Urgent",
      "High priority",
      "New",
      "For: Chairperson",
      "ben@example.com",
    ]);
  });

  it("shows the text of a ticket that is not sorted", async () => {
    await setup([handlerTicket({ responsible: null, result: null })]);

    expect(screen.getByRole("link")).toHaveTextContent("Water everywhere!");
    expect(screen.getAllByRole("cell").filter((cell) => /Not sorted/.test(cell.textContent!)))
      .toHaveLength(3);
  });

  it("gives a committee member no column, filter or group about other roles", async () => {
    await setup([senderTicket({ id: 4 }), handlerTicket({ id: 3 })], treasurer);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Tickets for the Treasurer");
    // Their own ticket for another role is not here.
    expect(ids()).toEqual([3]);
    expect(screen.queryByRole("columnheader", { name: /Responsible/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Responsible")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Not sorted/ })).not.toBeInTheDocument();
  });

  it("sorts with the headings", async () => {
    const low = handlerTicket({ id: 3 });
    low.result = { ...low.result!, priority: "low" };
    const user = await setup([low, handlerTicket({ id: 2 }), handlerTicket({ id: 1 })]);
    const heading = () => screen.getByRole("columnheader", { name: /Priority/ });
    expect(heading()).not.toHaveAttribute("aria-sort");

    await user.click(within(heading()).getByRole("button"));
    expect(ids()).toEqual([2, 1, 3]);
    expect(heading()).toHaveAttribute("aria-sort", "descending");
    expect(window.location.search).toBe("?sort=priority");

    await user.click(within(heading()).getByRole("button"));
    expect(ids()).toEqual([3, 2, 1]);
    expect(heading()).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getByLabelText("Sort by")).toHaveDisplayValue("Priority, low first");
  });

  it("sorts with the select of a small screen", async () => {
    const user = await setup([
      handlerTicket({ id: 2, createdBy: "zoe@example.com" }),
      handlerTicket({ id: 1 }),
    ]);

    await user.selectOptions(screen.getByLabelText("Sort by"), "Resident, A to Z");

    expect(ids()).toEqual([1, 2]);
  });
});

describe("the filters", () => {
  it("count every ticket, and a click shows that status", async () => {
    const user = await setup([
      handlerTicket({ id: 3, responsible: null, result: null }),
      handlerTicket({ id: 2, status: "acting" }),
      handlerTicket({ id: 1, status: "closed" }),
    ]);
    const group = within(screen.getByRole("group", { name: "Status" }));
    expect(group.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "2 All open",
      "1 Not sorted",
      "1 New",
      "0 Under review",
      "1 Acting",
      "0 Postponed",
      "0 Rejected",
      "1 Closed",
    ]);
    expect(count("2 All open")).toHaveAttribute("aria-pressed", "true");

    await user.click(count("1 Closed"));

    expect(ids()).toEqual([1]);
    expect(count("1 Closed")).toHaveAttribute("aria-pressed", "true");
    expect(count("2 All open")).toHaveAttribute("aria-pressed", "false");
    expect(window.location.search).toBe("?status=closed");
  });

  it("come from the address", async () => {
    typeAddress("/tickets?status=acting&responsible=treasurer");
    await setup([
      handlerTicket({ id: 2, status: "acting", responsible: "treasurer" }),
      handlerTicket({ id: 1, status: "acting" }),
    ]);

    expect(ids()).toEqual([2]);
    expect(screen.getByLabelText("Responsible")).toHaveValue("treasurer");
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeInTheDocument();
  });

  it("never put the search text in the address", async () => {
    const user = await setup([handlerTicket({ id: 2, text: "Smoke!" }), handlerTicket({ id: 1 })]);

    await user.type(screen.getByRole("searchbox", { name: "Search" }), "smoke");

    expect(ids()).toEqual([2]);
    expect(window.location.href).not.toContain("smoke");
    expect(screen.getByText("1 to 1 of 1")).toHaveAttribute("role", "status");
  });

  it("can be cleared, and the chosen status stays", async () => {
    typeAddress("/tickets?status=acting&priority=low");
    const user = await setup([handlerTicket({ status: "acting" })]);
    expect(screen.getByText(/No tickets match these filters/)).toBeInTheDocument();
    expect(await screen.findByText("0 tickets")).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox"), "x");

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(ids()).toEqual([1]);
    expect(window.location.search).toBe("?status=acting");
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Clear filters" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Clear filters" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("open and close on a small screen", async () => {
    const user = await setup([]);
    const button = screen.getByRole("button", { name: "Filters" });
    expect(button).toHaveAttribute("aria-expanded", "false");

    await user.click(button);

    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("There are no tickets here yet.")).toBeInTheDocument();
  });
});

describe("the pages of the table", () => {
  const next = () => screen.getByRole("button", { name: "Next" });
  const previous = () => screen.getByRole("button", { name: "Previous" });

  it("show 12 tickets at a time, and keep the focus at the end", async () => {
    const user = await setup(many(14));
    expect(ids()).toHaveLength(12);
    expect(previous()).toHaveAttribute("aria-disabled", "true");

    await user.click(next());

    expect(ids()).toEqual([2, 1]);
    expect(screen.getByText("13 to 14 of 14")).toBeInTheDocument();
    expect(window.location.search).toBe("?page=2");
    expect(next()).toHaveFocus();
    await user.click(next());
    expect(window.location.search).toBe("?page=2");

    await user.click(previous());
    expect(window.location.search).toBe("");
  });

  it("start again on the first page after a new filter or search", async () => {
    typeAddress("/tickets?page=2");
    const user = await setup(many(14));

    await user.type(screen.getByRole("searchbox"), "w");
    expect(window.location.search).toBe("");

    await user.click(next());
    await user.selectOptions(screen.getByLabelText("Priority"), "High");
    expect(window.location.search).toBe("?priority=high");
  });

  it("show the last page when the address asks for more", async () => {
    typeAddress("/tickets?page=9");
    await setup(many(14));

    expect(ids()).toEqual([2, 1]);
  });
});
