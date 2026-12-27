import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError } from "../../../src/api/ticketClient";
import TicketsPage from "../../../src/components/tickets/TicketsPage";
import type { HandlerTicket, SavedTicket } from "../../../src/types";
import { fakeClient, handlerTicket, senderTicket } from "../../fakes";

function setup(committee: boolean, tickets: SavedTicket[], list = vi.fn()) {
  if (!list.getMockImplementation()) list.mockResolvedValue(tickets);
  const onSessionEnded = vi.fn();
  render(
    <TicketsPage
      title="Tickets"
      client={fakeClient({ list })}
      committee={committee}
      onSessionEnded={onSessionEnded}
    />,
  );
  return { onSessionEnded, user: userEvent.setup() };
}

const withSummary = (id: number, summary: string, extra: Partial<HandlerTicket> = {}) => {
  const ticket = handlerTicket({ id, ...extra });
  return { ...ticket, result: { ...ticket.result!, summary } };
};

describe("the list of a resident", () => {
  it("shows the start of their own text, the status and the last change", async () => {
    setup(false, [senderTicket({ id: 7, status: "closed", text: "w".repeat(141) })]);

    const row = await screen.findByRole("link");
    expect(row).toHaveAttribute("href", "/tickets/7");
    expect(row).toHaveTextContent(`Closed${"w".repeat(140)}…#7, last change 26 Dec`);
    expect(screen.queryByLabelText("Show")).not.toBeInTheDocument();
  });

  it("says what to do when there is no ticket", async () => {
    setup(false, []);

    expect(await screen.findByText(/You have no tickets yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New ticket" })).toHaveAttribute("href", "/");
  });
});

describe("the list of the committee", () => {
  it("shows open tickets first by priority, and the rest on request", async () => {
    const low = withSummary(3, "Bench");
    low.result.priority = "low";
    const closed = withSummary(1, "Old", { status: "closed" });
    const { user } = setup(true, [low, withSummary(2, "Leak"), closed]);

    const rows = await screen.findAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Leak"),
      expect.stringContaining("Bench"),
    ]);
    expect(rows[0]).toHaveTextContent("ben@example.com · For: Chairperson");

    await user.selectOptions(screen.getByLabelText("Show"), "Rejected and closed");
    expect(screen.getByRole("listitem")).toHaveTextContent("Old");
  });

  it("puts tickets that are not sorted first, and my own at the end", async () => {
    const unsorted = handlerTicket({ id: 2, text: "Smoke!", responsible: null, result: null });
    setup(true, [senderTicket({ id: 4, text: "Mine" }), withSummary(3, "Leak"), unsorted]);

    const rows = await screen.findAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Not sorted");
    expect(rows[0]).toHaveTextContent("Smoke!");
    expect(rows[0]).toHaveTextContent("For: nobody yet");
    expect(rows[1]).toHaveTextContent("Leak");
    expect(rows[2]).toHaveTextContent("Mine");
    expect(rows[2]).toHaveTextContent("Your own ticket");
  });
});

describe("loading", () => {
  it("can try again after an error", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(new TicketApiError("network", "x"))
      .mockResolvedValue([senderTicket()]);
    const { user } = setup(false, [], list);
    expect(screen.getByRole("status")).toHaveTextContent("Loading tickets");

    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();

    expect(await screen.findByText("Water everywhere!")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("asks for a login when the session ended", async () => {
    const list = vi.fn().mockRejectedValue(new TicketApiError("logged_out", "x"));
    const { onSessionEnded } = setup(false, [], list);

    await screen.findByRole("alert");
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });
});
