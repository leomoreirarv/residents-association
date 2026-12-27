import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type SavedTicketsClient } from "../../../src/api/ticketClient";
import TicketPage from "../../../src/components/tickets/TicketPage";
import type { HandlerChange, HandlerMessage, TicketDetail } from "../../../src/types";
import { at, fakeClient, handlerDetail, senderDetail } from "../../fakes";

function setup(
  detail: TicketDetail,
  overrides: Partial<SavedTicketsClient> = {},
  { isAdmin = false } = {},
) {
  const client = fakeClient({ open: vi.fn().mockResolvedValue(detail), ...overrides });
  const onLeave = vi.fn();
  // Made once, as in App. A new onView would load the ticket again.
  const onView = vi.fn();
  const onSessionEnded = vi.fn();
  function Page() {
    const [replyText, setReplyText] = useState("");
    return (
      <TicketPage
        id={1}
        client={client}
        isAdmin={isAdmin}
        replyText={replyText}
        onReplyChange={setReplyText}
        listHref="/tickets?status=acting"
        onView={onView}
        onLeave={onLeave}
        onSessionEnded={onSessionEnded}
      />
    );
  }
  render(<Page />);
  return { client, onLeave, user: userEvent.setup() };
}

const save = () => screen.getByRole("button", { name: "Save changes" });
const optionsOf = (select: HTMLElement) =>
  [...select.querySelectorAll("option")].map((option) => option.textContent);
const sam = { email: "sam@example.com", role: "secretary", asAdmin: false } as const;

describe("one ticket for the committee", () => {
  it("has the summary as the title, the card, and the facts", async () => {
    setup(handlerDetail());

    expect(await screen.findByRole("heading", { level: 1, name: "#1 Water leak." })).toBeVisible();
    expect(document.title).toBe("Ticket #1, Residents Association");
    expect(screen.getByRole("heading", { name: "Urgent: needs action now" })).toBeVisible();
    expect(screen.getByRole("link", { name: "Back to tickets" })).toHaveAttribute(
      "href",
      "/tickets?status=acting",
    );
    const facts = screen.getAllByRole("definition").map((fact) => fact.textContent);
    expect(facts).toEqual(["High", "Negative", "ben@example.com", expect.stringMatching("26 Dec")]);
  });

  it("shows replies, new statuses and forwards in order of time", async () => {
    const reply = (values: Partial<HandlerMessage>): HandlerMessage => ({
      author: sam,
      mine: false,
      text: "Which floor?",
      createdAt: at("12:00:00"),
      ...values,
    });
    const change = { author: sam, mine: false };
    const changes: HandlerChange[] = [
      { ...change, kind: "status", value: "acting", createdAt: at("11:00:00") },
      {
        author: { ...sam, asAdmin: true },
        mine: false,
        kind: "responsible",
        value: "treasurer",
        createdAt: at("13:00:00"),
      },
    ];
    const ben = { email: "ben@example.com", role: "resident", asAdmin: false } as const;
    const messages = [
      reply({}),
      reply({ author: ben, text: "The second.", createdAt: at("14:00:00") }),
      reply({ mine: true, text: "Thanks.", createdAt: at("15:00:00") }),
    ];
    setup(handlerDetail({}, { messages, changes }));

    const list = await screen.findByRole("list", { name: "History" });
    const entries = within(list).getAllByRole("listitem");
    // Every entry starts with its time.
    expect(entries.map((entry) => entry.textContent!.replace(/^26 Dec, \d\d:\d\d/, ""))).toEqual([
      "ben@example.com sent the ticket",
      "Secretary (sam@example.com) changed the status to Acting",
      "Secretary (sam@example.com) repliedWhich floor?",
      "Admin (sam@example.com) sent the ticket to the Treasurer",
      "ben@example.com repliedThe second.",
      "You repliedThanks.",
    ]);
  });

  it("offers nothing that the API does not allow", async () => {
    setup(handlerDetail({ canChangeStatus: false, canForward: false }));

    await screen.findByLabelText("Reply to the resident");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("sends a reply", async () => {
    const reply = vi.fn().mockResolvedValue(handlerDetail());
    const { user } = setup(handlerDetail(), { reply });

    await user.type(await screen.findByLabelText("Reply to the resident"), "Which floor?");
    await user.click(screen.getByRole("button", { name: "Send reply" }));

    expect(reply).toHaveBeenCalledWith(1, "Which floor?");
    expect(await screen.findByText("Reply sent.")).toHaveAttribute("role", "status");
  });
});

describe("changing a ticket", () => {
  it("saves the status and the role with one call", async () => {
    const saved = handlerDetail({ status: "postponed", responsible: "treasurer" });
    const change = vi.fn().mockResolvedValue(saved);
    const { user } = setup(handlerDetail(), { change }, { isAdmin: true });

    const status = await screen.findByLabelText("Status");
    expect(optionsOf(status)).toEqual([
      "New",
      "Under review",
      "Acting",
      "Postponed",
      "Rejected",
      "Closed",
    ]);
    expect(within(status).getByRole("option", { name: "New" })).toBeDisabled();
    expect(save()).toHaveAttribute("aria-disabled", "true");

    await user.selectOptions(status, "Postponed");
    await user.selectOptions(screen.getByLabelText("Responsible"), "Treasurer");
    expect(change).not.toHaveBeenCalled();
    await user.click(save());

    expect(change).toHaveBeenCalledExactlyOnceWith(1, {
      status: "postponed",
      responsible: "treasurer",
    });
    expect(await screen.findByText("Changes saved.")).toHaveAttribute("role", "status");
    expect(save()).toHaveFocus();
    expect(save()).toHaveAttribute("aria-disabled", "true");
    expect(status).toHaveValue("postponed");
    expect(optionsOf(status)).not.toContain("New");

    await user.selectOptions(status, "Closed");
    expect(screen.queryByText("Changes saved.")).not.toBeInTheDocument();
  });

  it("sends only what is different", async () => {
    const change = vi.fn().mockResolvedValue(handlerDetail({ status: "acting" }));
    const { user } = setup(handlerDetail(), { change });

    await user.selectOptions(await screen.findByLabelText("Responsible"), "Treasurer");
    await user.selectOptions(screen.getByLabelText("Responsible"), "Chairperson");
    await user.selectOptions(screen.getByLabelText("Status"), "Acting");
    await user.click(save());

    expect(change).toHaveBeenCalledWith(1, { status: "acting" });
  });

  it("keeps the choice when saving fails", async () => {
    const change = vi.fn().mockRejectedValue(new TicketApiError("network", "x"));
    const { user } = setup(handlerDetail(), { change });

    await user.selectOptions(await screen.findByLabelText("Status"), "Acting");
    await user.click(save());

    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server");
    expect(screen.getByLabelText("Status")).toHaveValue("acting");
    expect(save()).toHaveAttribute("aria-disabled", "false");
  });

  it("lets an admin choose the role of a ticket that is not sorted", async () => {
    const change = vi
      .fn()
      .mockResolvedValue(handlerDetail({ responsible: "secretary", result: null }));
    const unsorted = handlerDetail({ responsible: null, result: null });
    const { user, onLeave } = setup(unsorted, { change }, { isAdmin: true });

    expect(
      await screen.findByRole("heading", { name: "Not sorted: choose who is responsible" }),
    ).toBeVisible();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("#1 Water everywhere!");
    const select = screen.getByLabelText("Responsible");
    expect(select).toHaveDisplayValue("Choose a role");
    await user.selectOptions(select, "Secretary");
    await user.click(save());

    expect(change).toHaveBeenCalledWith(1, { responsible: "secretary" });
    expect(await screen.findByRole("heading", { name: "Not sorted" })).toBeVisible();
    expect(optionsOf(select)).not.toContain("Choose a role");
    expect(onLeave).not.toHaveBeenCalled();
  });

  it.each([
    ["somebody else's ticket", null],
    ["their own ticket", senderDetail()],
  ])("leaves the page after sending %s to another role", async (_whose, answer) => {
    const { user, onLeave } = setup(handlerDetail(), { change: vi.fn().mockResolvedValue(answer) });

    await user.selectOptions(await screen.findByLabelText("Responsible"), "Treasurer");
    await user.click(save());

    expect(onLeave).toHaveBeenCalledWith(
      "Ticket #1 sent to the Treasurer. It is no longer in your list.",
    );
  });
});

describe("a reply that is not sent", () => {
  async function forwardWithReply(isAdmin = false) {
    const change = vi.fn().mockResolvedValue(isAdmin ? handlerDetail() : null);
    const tools = setup(handlerDetail(), { change }, { isAdmin });
    await tools.user.type(await screen.findByLabelText("Reply to the resident"), "Hello");
    await tools.user.selectOptions(screen.getByLabelText("Responsible"), "Treasurer");
    await tools.user.click(save());
    return { ...tools, change };
  }

  it("stops the forward, and the way back leads to the reply", async () => {
    const { user, change } = await forwardWithReply();

    const back = screen.getByRole("button", { name: "Back to my reply" });
    expect(change).not.toHaveBeenCalled();
    expect(back).toHaveFocus();
    expect(back).toHaveAccessibleDescription(/You lose it when you send the ticket/);
    await user.click(back);

    expect(screen.getByLabelText("Reply to the resident")).toHaveFocus();
    expect(screen.getByLabelText("Reply to the resident")).toHaveValue("Hello");
    expect(screen.getByLabelText("Responsible")).toHaveValue("treasurer");
    expect(save()).toBeVisible();
  });

  it("can be given up", async () => {
    const { user, change, onLeave } = await forwardWithReply();

    await user.click(screen.getByRole("button", { name: "Save without my reply" }));

    expect(change).toHaveBeenCalledExactlyOnceWith(1, { responsible: "treasurer" });
    expect(onLeave).toHaveBeenCalledOnce();
  });

  it("is no problem for an admin, who still sees the ticket", async () => {
    const { change } = await forwardWithReply(true);

    expect(change).toHaveBeenCalledOnce();
    expect(screen.getByLabelText("Reply to the resident")).toHaveValue("Hello");
  });

  it("is no problem for a new status", async () => {
    const change = vi.fn().mockResolvedValue(handlerDetail({ status: "acting" }));
    const { user } = setup(handlerDetail(), { change });
    await user.type(await screen.findByLabelText("Reply to the resident"), "Hello");

    await user.selectOptions(screen.getByLabelText("Status"), "Acting");
    await user.click(save());

    expect(change).toHaveBeenCalledOnce();
  });
});
