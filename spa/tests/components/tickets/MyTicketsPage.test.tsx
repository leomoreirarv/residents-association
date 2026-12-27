import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError } from "../../../src/api/ticketClient";
import MyTicketsPage from "../../../src/components/tickets/MyTicketsPage";
import type { SavedTicket } from "../../../src/types";
import { fakeClient, handlerTicket, senderTicket } from "../../fakes";

function setup(tickets: SavedTicket[], list = vi.fn().mockResolvedValue(tickets)) {
  const onSessionEnded = vi.fn();
  render(<MyTicketsPage title="My tickets" client={fakeClient({ list })} onSessionEnded={onSessionEnded} />);
  return { onSessionEnded, user: userEvent.setup() };
}

describe("my tickets", () => {
  it("shows the start of their own text, the status and the last change", async () => {
    setup([senderTicket({ id: 7, status: "closed", text: "w".repeat(141) })]);

    const row = await screen.findByRole("link");
    expect(row).toHaveAttribute("href", "/tickets/7");
    expect(row).toHaveTextContent(`Closed${"w".repeat(140)}…#7, last change 26 Dec`);
  });

  it("shows the committee only what they sent, in their own words", async () => {
    setup([
      senderTicket({ id: 4, text: "For another role" }),
      handlerTicket({ id: 3, text: "For my role", mine: true }),
      handlerTicket({ id: 2 }),
    ]);

    const rows = await screen.findAllByRole("link");
    expect(rows.map((row) => row.getAttribute("href"))).toEqual(["/tickets/4", "/tickets/3"]);
    expect(rows[1]).toHaveTextContent("For my role");
    expect(rows[1]).not.toHaveTextContent("Water leak.");
  });

  it("says what to do when there is no ticket", async () => {
    setup([]);

    expect(await screen.findByText(/You have no tickets yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "New ticket" })).toHaveAttribute("href", "/");
  });

  it("can try again after an error", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(new TicketApiError("network", "x"))
      .mockResolvedValue([senderTicket()]);
    const { user } = setup([], list);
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
    const { onSessionEnded } = setup([], list);

    await screen.findByRole("alert");
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });
});
