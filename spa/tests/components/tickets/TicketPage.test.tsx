import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type SavedTicketsClient } from "../../../src/api/ticketClient";
import TicketPage from "../../../src/components/tickets/TicketPage";
import type { HandlerMessage, TicketDetail } from "../../../src/types";
import {
  at,
  fakeClient,
  handlerDetail,
  senderDetail,
  senderTicket,
  typeAddress,
} from "../../fakes";

function setup(detail: TicketDetail, overrides: Partial<SavedTicketsClient> = {}) {
  const client = fakeClient({ open: vi.fn().mockResolvedValue(detail), ...overrides });
  const onSessionEnded = vi.fn();
  render(<TicketPage id={1} client={client} onSessionEnded={onSessionEnded} />);
  return { client, onSessionEnded, user: userEvent.setup() };
}

const entries = async () =>
  within(await screen.findByRole("list", { name: "Timeline" })).getAllByRole("listitem");

const question: HandlerMessage = {
  author: { email: "sam@example.com", role: "secretary", asAdmin: false },
  mine: false,
  text: "Which floor?",
  createdAt: at("11:00:00"),
};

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
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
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

    expect(await screen.findByRole("alert")).toHaveTextContent("This ticket does not exist.");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});

describe("the committee", () => {
  it("sees the card, the text and who replied", async () => {
    const admin = { ...question, author: { ...question.author, role: "resident", asAdmin: true } };
    const resident = {
      ...question,
      author: { email: "ben@example.com", role: "resident", asAdmin: false },
    };
    setup(handlerDetail({}, [question, admin, resident] as HandlerMessage[]));

    expect(await screen.findByRole("heading", { name: "Urgent" })).toBeInTheDocument();
    expect(screen.getByText("Water leak.")).toBeInTheDocument();
    const [sent, first, second, third] = await entries();
    expect(sent).toHaveTextContent(/^ben@example.com sent the ticket/);
    expect(first).toHaveTextContent(/^Secretary · sam@example.com replied/);
    expect(second).toHaveTextContent(/^Admin · sam@example.com replied/);
    expect(third).toHaveTextContent(/^ben@example.com replied/);
  });

  it("offers no form that the API does not allow", async () => {
    setup(handlerDetail({ canChangeStatus: false, canForward: false, responsible: null }));

    await screen.findByLabelText("Write a reply");
    expect(screen.queryByLabelText("Status")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Responsible")).not.toBeInTheDocument();
  });

  it("changes the status with a button", async () => {
    const setStatus = vi.fn().mockResolvedValue(handlerDetail({ status: "postponed" }));
    const { user } = setup(handlerDetail(), { setStatus });

    const select = await screen.findByLabelText("Status");
    expect([...select.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "Choose a status",
      "Under review",
      "Acting",
      "Postponed",
      "Rejected",
      "Closed",
    ]);
    expect(screen.getByRole("button", { name: "Save status" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.selectOptions(select, "Postponed");
    expect(setStatus).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Save status" }));

    expect(setStatus).toHaveBeenCalledWith(1, "postponed");
    expect(await screen.findByText("Postponed", { selector: ".status" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save status" })).toHaveFocus();
    expect(select).toHaveValue("postponed");
    expect(screen.getByText("Status saved.")).toHaveAttribute("role", "status");

    await user.selectOptions(select, "Closed");
    expect(screen.queryByText("Status saved.")).not.toBeInTheDocument();
  });

  it("lets an admin give a ticket that is not sorted to a role", async () => {
    const unsorted = handlerDetail({ responsible: null, result: null });
    const forward = vi
      .fn()
      .mockResolvedValue(handlerDetail({ responsible: "secretary", result: null }));
    const { user } = setup(unsorted, { forward });

    expect(await screen.findByRole("heading", { name: "Not sorted" })).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Responsible"), "Secretary");
    await user.click(screen.getByRole("button", { name: "Send to this role" }));

    expect(forward).toHaveBeenCalledWith(1, "secretary");
    expect(await screen.findByText("Secretary", { selector: ".badge" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(screen.queryByLabelText("Responsible")).not.toBeInTheDocument();
  });

  it("goes back to the list when the ticket is not visible any more", async () => {
    typeAddress("/tickets/1");
    const { user } = setup(handlerDetail({ responsible: null, result: null }), {
      forward: vi.fn().mockResolvedValue(null),
    });

    await user.selectOptions(await screen.findByLabelText("Responsible"), "Secretary");
    await user.click(screen.getByRole("button", { name: "Send to this role" }));

    expect(window.location.pathname).toBe("/tickets");
  });
});
