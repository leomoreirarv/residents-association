import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TicketCard, cardComponents } from "../../../src/components/cards";
import type { HandlerTicket } from "../../../src/types";
import { handlerTicket } from "../../fakes";

const result = handlerTicket().result!;

/** The text after each heading, in the order of the page. */
function show(ticket: Partial<HandlerTicket>) {
  const { container } = render(<TicketCard ticket={handlerTicket(ticket)} />);
  return [...container.querySelectorAll("h2, h3, p")].map((element) => element.textContent);
}

describe("card map", () => {
  it("has one card for each card type", () => {
    expect(Object.keys(cardComponents).sort()).toEqual([
      "complaint",
      "general",
      "question",
      "urgent",
    ]);
  });

  it.each([
    ["urgent", "Urgent: needs action now"],
    ["question", "Question: the resident needs an answer"],
    ["complaint", "Complaint: the resident is unhappy"],
    ["general", "General message"],
  ] as const)("the %s card has its own title and the same parts", (cardType, title) => {
    expect(show({ result: { ...result, cardType } })).toEqual([
      title,
      "AI summary",
      "Water leak.",
      "What the resident wrote",
      "Water everywhere!",
    ]);
    const card = screen.getByRole("heading", { level: 2 }).parentElement;
    expect(card).toHaveAttribute("data-card-type", cardType);
  });

  it.each([
    [null, "Not sorted: choose who is responsible"],
    ["secretary", "Not sorted"],
  ] as const)("a ticket without an AI summary says so (responsible: %s)", (responsible, title) => {
    expect(show({ result: null, responsible })).toEqual([
      title,
      "AI summary",
      "The AI has not sorted this ticket.",
      "What the resident wrote",
      "Water everywhere!",
    ]);
  });
});
