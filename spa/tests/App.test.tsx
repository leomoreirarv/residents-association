import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import App from "../src/App";
import type { TicketResult, User } from "../src/types";
import { fakeClient, savedTicket } from "./fakes";

const resident: User = { email: "ben@example.com", role: "resident", isAdmin: false };

const result: TicketResult = {
  priority: "low",
  summary: "The garden bench is broken.",
  responsible: "secretary",
  sentiment: "high",
  cardType: "general",
  reply: "That is great to hear!",
};

async function writeAndSend(text: string) {
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: "Your message" }), text);
  await user.click(screen.getByRole("button", { name: "Send" }));
}

describe("App", () => {
  it("shows an empty state before the first message", () => {
    const client = fakeClient({ classify: vi.fn() });

    render(<App client={client} user={resident} onSessionEnded={vi.fn()} onUserChanged={vi.fn()} />);

    expect(screen.getByText(/Write a message/)).toBeInTheDocument();
  });

  it("sends the message and shows the response underneath the form", async () => {
    const client = fakeClient({ classify: vi.fn().mockResolvedValue(result) });
    const { container } = render(<App client={client} user={resident} onSessionEnded={vi.fn()} onUserChanged={vi.fn()} />);

    await writeAndSend("The bench is broken");

    expect(client.classify).toHaveBeenCalledWith("The bench is broken");
    const reply = await screen.findByText("That is great to hear!");
    const textarea = container.querySelector("textarea")!;
    // The reply comes after the textarea in the page.
    expect(
      textarea.compareDocumentPosition(reply) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByText(/Write a message/)).not.toBeInTheDocument();
  });

  it("shows the card for the card type the API returned", async () => {
    const client = fakeClient({
      classify: vi.fn().mockResolvedValue({ ...result, cardType: "urgent" }),
    });
    render(<App client={client} user={resident} onSessionEnded={vi.fn()} onUserChanged={vi.fn()} />);

    await writeAndSend("Water everywhere");

    expect(await screen.findByRole("heading", { name: "Urgent" })).toBeInTheDocument();
  });

  it("shows an error when the API fails", async () => {
    const client = fakeClient({ classify: vi.fn().mockRejectedValue(new Error("boom")) });
    render(<App client={client} user={resident} onSessionEnded={vi.fn()} onUserChanged={vi.fn()} />);

    await writeAndSend("Hello");

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  });

  it("shows a resident their own tickets and keeps the conversation", async () => {
    const client = fakeClient({
      classify: vi.fn().mockResolvedValue(result),
      list: vi.fn().mockResolvedValue([savedTicket()]),
    });
    const user = userEvent.setup();
    render(<App client={client} user={resident} onSessionEnded={vi.fn()} onUserChanged={vi.fn()} />);
    await writeAndSend("The bench is broken");

    await user.click(screen.getByRole("button", { name: "My tickets" }));
    expect(await screen.findByText("Water leak.")).toBeVisible();
    expect(screen.getByText("That is great to hear!")).not.toBeVisible();

    await user.click(screen.getByRole("button", { name: "New ticket" }));
    expect(screen.getByText("That is great to hear!")).toBeVisible();
  });

  it.each([
    ["chair_person", false, "Tickets"],
    ["treasurer", false, "Tickets"],
    ["secretary", false, "Tickets"],
    ["secretary", true, "All tickets"],
    ["resident", true, "All tickets"],
  ] as const)(
    "opens on the tickets for the role %s, admin: %s",
    async (role, isAdmin, label) => {
      const client = fakeClient({ list: vi.fn().mockResolvedValue([savedTicket()]) });

      render(<App client={client} user={{ ...resident, role, isAdmin }} onSessionEnded={vi.fn()} onUserChanged={vi.fn()} />);

      expect(await screen.findByText("Water leak.")).toBeVisible();
      expect(screen.getByRole("button", { name: label })).toHaveAttribute(
        "aria-current",
        "page",
      );
    },
  );

  it("shows the Members page only to an admin, whatever their role is", async () => {
    const props = { client: fakeClient(), onSessionEnded: vi.fn(), onUserChanged: vi.fn() };
    const { rerender } = render(<App {...props} user={{ ...resident, role: "chair_person" }} />);
    expect(screen.queryByRole("button", { name: "Members" })).not.toBeInTheDocument();

    rerender(<App {...props} user={{ ...resident, isAdmin: true }} />);
    await userEvent.click(screen.getByRole("button", { name: "Members" }));

    expect(await screen.findByRole("heading", { name: "Add a member" })).toBeVisible();
  });
});
