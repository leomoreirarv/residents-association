import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { TicketClient } from "../src/api/ticketClient";
import App from "../src/App";
import type { TicketResult } from "../src/types";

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
    const client: TicketClient = { classify: vi.fn() };

    render(<App client={client} onSessionEnded={vi.fn()} />);

    expect(screen.getByText(/Write a message/)).toBeInTheDocument();
  });

  it("sends the message and shows the response underneath the form", async () => {
    const client: TicketClient = { classify: vi.fn().mockResolvedValue(result) };
    const { container } = render(<App client={client} onSessionEnded={vi.fn()} />);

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
    const client: TicketClient = {
      classify: vi.fn().mockResolvedValue({ ...result, cardType: "urgent" }),
    };
    render(<App client={client} onSessionEnded={vi.fn()} />);

    await writeAndSend("Water everywhere");

    expect(await screen.findByRole("heading", { name: "Urgent" })).toBeInTheDocument();
  });

  it("shows an error when the API fails", async () => {
    const client: TicketClient = { classify: vi.fn().mockRejectedValue(new Error("boom")) };
    render(<App client={client} onSessionEnded={vi.fn()} />);

    await writeAndSend("Hello");

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  });
});
