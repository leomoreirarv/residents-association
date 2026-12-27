import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type SavedTicketsClient } from "../../../src/api/ticketClient";
import TicketPage from "../../../src/components/tickets/TicketPage";
import type { TicketDetail } from "../../../src/types";
import { at, fakeClient, senderDetail, senderTicket } from "../../fakes";

function setup(detail: TicketDetail, overrides: Partial<SavedTicketsClient> = {}) {
  const client = fakeClient({ open: vi.fn().mockResolvedValue(detail), ...overrides });
  const onSessionEnded = vi.fn();
  // Made once, as in App. A new onView would load the ticket again.
  const onView = vi.fn();
  function Page() {
    const [replyText, setReplyText] = useState("");
    return (
      <TicketPage
        id={1}
        client={client}
        isAdmin={false}
        replyText={replyText}
        onReplyChange={setReplyText}
        listHref="/tickets"
        onView={onView}
        onLeave={vi.fn()}
        onSessionEnded={onSessionEnded}
      />
    );
  }
  render(<Page />);
  return { client, onSessionEnded, user: userEvent.setup() };
}

const entries = async () =>
  within(await screen.findByRole("list", { name: "Timeline" })).getAllByRole("listitem");

describe("the sender", () => {
  it("sees a timeline with replies and status changes in order of time", async () => {
    setup(
      senderDetail({
        ticket: senderTicket({ status: "acting" }),
        messages: [
          { by: "committee", text: "Which floor?", createdAt: at("12:00:00") },
          { by: "you", text: "The second.", createdAt: at("14:00:00.5") },
        ],
        changes: [
          { by: "committee", status: "under_review", createdAt: at("11:00:00") },
          { by: "committee", status: "acting", createdAt: at("13:00:00") },
        ],
      }),
    );

    expect((await entries()).map((entry) => entry.textContent)).toEqual([
      expect.stringMatching(/^You sent the ticket, 26 Dec, \d\d:\d\dWater everywhere!$/),
      expect.stringMatching(/^Committee changed the status to Under review, 26 Dec, \d\d:\d\d$/),
      expect.stringMatching(/^Committee replied, .*Which floor\?$/),
      expect.stringMatching(/^Committee changed the status to Acting, /),
      expect.stringMatching(/^You replied, .*The second\.$/),
    ]);
    expect(screen.getByText("Acting", { selector: ".status" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Back to tickets" })).not.toBeInTheDocument();
  });

  it("sends a reply and empties the box", async () => {
    const reply = vi.fn().mockResolvedValue(
      senderDetail({
        messages: [{ by: "you", text: "The second.", createdAt: at("14:00:00") }],
      }),
    );
    const { user } = setup(senderDetail(), { reply });

    const box = await screen.findByLabelText("Write a reply");
    await user.type(box, " The second. ");
    await user.click(screen.getByRole("button", { name: "Send reply" }));

    expect(reply).toHaveBeenCalledWith(1, "The second.");
    expect((await entries())[1]).toHaveTextContent("The second.");
    expect(box).toHaveValue("");
    expect(screen.getByRole("button", { name: "Send reply" })).toHaveFocus();
    expect(screen.getByText("Reply sent.")).toHaveAttribute("role", "status");

    await user.type(box, "M");
    expect(screen.queryByText("Reply sent.")).not.toBeInTheDocument();
  });

  it("keeps the text when the session ended", async () => {
    const reply = vi.fn().mockRejectedValue(new TicketApiError("logged_out", "x"));
    const { user, onSessionEnded } = setup(senderDetail(), { reply });

    const box = await screen.findByLabelText("Write a reply");
    await user.type(box, "The second.");
    await user.click(screen.getByRole("button", { name: "Send reply" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("You were logged out");
    expect(box).toHaveValue("The second.");
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });

  it("learns that a ticket does not exist", async () => {
    const open = vi.fn().mockRejectedValue(new TicketApiError("not_found", "x"));
    setup(senderDetail(), { open });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This ticket does not exist, or you cannot see it any more.",
    );
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});
