import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TicketCard, cardComponents } from "../../../src/components/cards";
import type { CardType, TicketResult } from "../../../src/types";

function resultWith(cardType: string): TicketResult {
  return {
    priority: "medium",
    summary: "Noise from flat 4.",
    sentiment: "low",
    // The cast lets a test send a value that the type system does not allow.
    cardType: cardType as CardType,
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
  ])("shows the %s card with the title %s", (cardType, title) => {
    const { container } = render(<TicketCard result={resultWith(cardType)} responsible="secretary" />);

    expect(container.querySelector(`[data-card-type="${cardType}"]`)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
  });

  it.each(["urgent", "question", "complaint", "general"])(
    "the %s card shows the summary and the badges",
    (cardType) => {
      const { container } = render(<TicketCard result={resultWith(cardType)} responsible="secretary" />);

      expect(container).toHaveTextContent("Noise from flat 4.");
      expect(container).toHaveTextContent("Medium priority");
      expect(container).toHaveTextContent("Negative");
      expect(container).toHaveTextContent("Secretary");
    },
  );

  it.each(["banner", "", "constructor", "__proto__"])(
    "shows the fallback card for the unknown card type %j",
    (cardType) => {
      const { container } = render(<TicketCard result={resultWith(cardType)} responsible="secretary" />);

      expect(container.querySelector('[data-card-type="fallback"]')).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Ticket" })).toBeInTheDocument();
      // The fallback still shows all the information.
      expect(container).toHaveTextContent("Noise from flat 4.");
    },
  );

  it("says so when the ticket is not sorted", () => {
    const { container } = render(<TicketCard result={null} responsible={null} />);

    expect(screen.getByRole("heading", { name: "Not sorted" })).toBeInTheDocument();
    expect(container).toHaveTextContent("Nobody responsible yet");
  });
});
