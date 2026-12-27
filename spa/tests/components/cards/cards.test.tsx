import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TicketCard, cardComponents } from "../../../src/components/cards";
import type { CardType, TicketResult } from "../../../src/types";

function resultWith(cardType: CardType): TicketResult {
  return {
    priority: "medium",
    summary: "Noise from flat 4.",
    sentiment: "low",
    cardType,
  };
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
    ["urgent", "Urgent"],
    ["question", "Question"],
    ["complaint", "Complaint"],
    ["general", "General"],
  ] as const)("shows the %s card with the title %s", (cardType, title) => {
    const { container } = render(<TicketCard result={resultWith(cardType)} responsible="secretary" />);

    expect(container.querySelector(`[data-card-type="${cardType}"]`)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
  });

  it.each(["urgent", "question", "complaint", "general"] as const)(
    "the %s card shows the summary and the badges",
    (cardType) => {
      const { container } = render(<TicketCard result={resultWith(cardType)} responsible="secretary" />);

      expect(container).toHaveTextContent("Noise from flat 4.");
      expect(container).toHaveTextContent("Medium priority");
      expect(container).toHaveTextContent("Negative");
      expect(container).toHaveTextContent("Secretary");
    },
  );

  it("says so when the ticket is not sorted", () => {
    const { container } = render(<TicketCard result={null} responsible={null} />);

    expect(screen.getByRole("heading", { name: "Not sorted" })).toBeInTheDocument();
    expect(container).toHaveTextContent("Nobody responsible yet");
  });
});
