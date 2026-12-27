import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type SavedTicketsClient } from "../../../src/api/ticketClient";
import TicketsPage from "../../../src/components/tickets/TicketsPage";
import type { Message, SavedTicket, TicketDetail } from "../../../src/types";
import { fakeClient, savedTicket } from "../../fakes";

const question: Message = {
  author: null,
  authorRole: "secretary",
  asAdmin: false,
  mine: false,
  text: "Which floor?",
  createdAt: "2026-12-26T11:00:00Z",
};

function detail(ticket: Partial<SavedTicket> = {}, messages: Message[] = []): TicketDetail {
  return { ticket: savedTicket(ticket), messages };
}

function setup(committee: boolean, overrides: Partial<SavedTicketsClient> = {}) {
  const client = fakeClient({
    list: vi.fn().mockResolvedValue([savedTicket()]),
    open: vi.fn().mockResolvedValue(detail()),
    ...overrides,
  });
  const onSessionEnded = vi.fn();
  render(<TicketsPage client={client} committee={committee} onSessionEnded={onSessionEnded} />);
  return { client, onSessionEnded, user: userEvent.setup() };
}

const openFirst = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole("button", { name: /Water leak/ }));

const withSummary = (id: number, summary: string, extra: Partial<SavedTicket> = {}) => {
  const ticket = savedTicket({ id, ...extra });
  return { ...ticket, result: { ...ticket.result, summary } };
};

describe("the list", () => {
  it("shows the committee open tickets first by priority, and the rest on request", async () => {
    const low = withSummary(3, "Bench");
    low.result.priority = "low";
    const { user } = setup(true, {
      list: vi
        .fn()
        .mockResolvedValue([low, withSummary(2, "Leak"), withSummary(1, "Old", { status: "closed" })]),
    });

    const rows = await screen.findAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining("Leak"),
      expect.stringContaining("Bench"),
    ]);
    expect(rows[0]).toHaveTextContent("ben@example.com");

    await user.selectOptions(screen.getByLabelText("Show"), "Rejected and closed");
    expect(screen.getByRole("listitem")).toHaveTextContent("Old");
  });

  it("shows a resident all their tickets with the status and no filter", async () => {
    setup(false, { list: vi.fn().mockResolvedValue([withSummary(1, "Old", { status: "closed" })]) });

    expect(await screen.findByRole("listitem")).toHaveTextContent("Closed");
    expect(screen.queryByLabelText("Show")).not.toBeInTheDocument();
  });

  it("says what to do when there is no ticket", async () => {
    setup(false, { list: vi.fn().mockResolvedValue([]) });

    expect(await screen.findByText(/You have no tickets yet/)).toBeInTheDocument();
  });

  it("can try again after an error", async () => {
    const list = vi
      .fn()
      .mockRejectedValueOnce(new TicketApiError("network", "x"))
      .mockResolvedValue([savedTicket()]);
    const { user } = setup(false, { list });

    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the server");
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Water leak.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("asks for a login when the session ended", async () => {
    const { onSessionEnded } = setup(false, {
      list: vi.fn().mockRejectedValue(new TicketApiError("logged_out", "x")),
    });

    await screen.findByRole("alert");
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });
});

describe("one ticket", () => {
  it("shows the text, the card and the replies", async () => {
    const { user } = setup(false, {
      open: vi.fn().mockResolvedValue(detail({ mine: true }, [question])),
    });
    await openFirst(user);

    expect(await screen.findByText("Water everywhere!")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Urgent" })).toBeInTheDocument();
    expect(screen.getByText("Which floor?")).toBeInTheDocument();
    expect(screen.getByText(/^Secretary · 26 Dec/)).toBeInTheDocument();
  });

  it("signs the work of an admin as Admin", async () => {
    const answer: Message = { ...question, authorRole: "resident", asAdmin: true };
    const { user } = setup(false, { open: vi.fn().mockResolvedValue(detail({}, [answer])) });
    await openFirst(user);

    expect(await screen.findByText(/^Admin · 26 Dec/)).toBeInTheDocument();
  });

  it.each([true, false])("offers no status form when the API does not allow it, committee: %s", async (committee) => {
    const { user } = setup(committee);
    await openFirst(user);

    await screen.findByLabelText("Your reply");
    expect(screen.queryByLabelText("Status")).not.toBeInTheDocument();
  });

  it("shows the status form when the API allows it", async () => {
    const allowed = { canChangeStatus: true };
    const setStatus = vi.fn().mockResolvedValue(detail({ ...allowed, status: "postponed" }));
    const { user } = setup(true, { open: vi.fn().mockResolvedValue(detail(allowed)), setStatus });
    await openFirst(user);

    const select = await screen.findByLabelText("Status");
    expect([...select.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "Choose a status",
      "Under review",
      "Acting",
      "Postponed",
      "Rejected",
      "Closed",
    ]);
    expect(screen.getByRole("button", { name: "Save status" })).toBeDisabled();
    await user.selectOptions(select, "Postponed");
    await user.click(screen.getByRole("button", { name: "Save status" }));

    expect(setStatus).toHaveBeenCalledWith(1, "postponed");
    expect(await screen.findByText("Postponed", { selector: ".status" })).toBeInTheDocument();
  });

  it("sends a reply and empties the box", async () => {
    const mine: Message = { ...question, mine: true, text: "The second." };
    const reply = vi.fn().mockResolvedValue(detail({}, [question, mine]));
    const { user } = setup(false, { reply });
    await openFirst(user);

    const box = await screen.findByLabelText("Your reply");
    await user.type(box, " The second. ");
    await user.click(screen.getByRole("button", { name: "Send reply" }));

    expect(reply).toHaveBeenCalledWith(1, "The second.");
    expect(await screen.findByText("The second.", { selector: ".bubble p" })).toBeInTheDocument();
    expect(box).toHaveValue("");
  });

  it("keeps the text when the session ended", async () => {
    const reply = vi.fn().mockRejectedValue(new TicketApiError("logged_out", "x"));
    const { user, onSessionEnded } = setup(false, { reply });
    await openFirst(user);

    const box = await screen.findByLabelText("Your reply");
    await user.type(box, "The second.");
    await user.click(screen.getByRole("button", { name: "Send reply" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("You were logged out");
    expect(box).toHaveValue("The second.");
    expect(onSessionEnded).toHaveBeenCalledOnce();
  });

  it("loads the list again on the way back", async () => {
    const { client, user } = setup(true);
    await openFirst(user);

    await user.click(screen.getByRole("button", { name: "Back to the list" }));

    expect(await screen.findByLabelText("Show")).toBeInTheDocument();
    expect(client.list).toHaveBeenCalledTimes(2);
  });
});
