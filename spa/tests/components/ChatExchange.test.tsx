import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ChatExchange from "../../src/components/ChatExchange";
import type { Exchange } from "../../src/hooks/useChat";
import type { TicketResult } from "../../src/types";

function exchange(overrides: Partial<Exchange> = {}): Exchange {
  return { id: 1, userText: "Water in the car park", status: "pending", ...overrides };
}

const result: TicketResult = {
  priority: "high",
  summary: "Water leak in the car park.",
  responsible: "chair_person",
  sentiment: "low",
  cardType: "urgent",
  reply: "I am sorry to hear about this experience.",
};

describe("ChatExchange", () => {
  it("shows what the user wrote", () => {
    render(<ChatExchange exchange={exchange()} />);

    expect(screen.getByText("Water in the car park")).toBeInTheDocument();
  });

  it("shows a waiting message while pending", () => {
    render(<ChatExchange exchange={exchange()} />);

    expect(screen.getByRole("status")).toHaveTextContent("Classifying");
  });

  it("shows the reply, the summary and the labels when done", () => {
    const { container } = render(
      <ChatExchange exchange={exchange({ status: "done", result })} />,
    );

    expect(container).toHaveTextContent("I am sorry to hear about this experience.");
    expect(container).toHaveTextContent("Water leak in the car park.");
    expect(container).toHaveTextContent("High priority");
    expect(container).toHaveTextContent("Negative");
    expect(container).toHaveTextContent("Chair person");
  });

  it("shows the card that matches the card type", () => {
    const { container } = render(
      <ChatExchange exchange={exchange({ status: "done", result })} />,
    );

    expect(container.querySelector('[data-card-type="urgent"]')).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Urgent" })).toBeInTheDocument();
  });

  it("marks the priority badge so it can be styled", () => {
    const { container } = render(
      <ChatExchange
        exchange={exchange({
          status: "done",
          result: {
            ...result,
            priority: "medium",
            responsible: "treasurer",
            sentiment: "normal",
          },
        })}
      />,
    );

    expect(container.querySelector('[data-priority="medium"]')).toBeInTheDocument();
    expect(container.querySelector('[data-sentiment="normal"]')).toBeInTheDocument();
  });

  it("shows the error as an alert", () => {
    render(
      <ChatExchange exchange={exchange({ status: "error", error: "Cannot reach the server." })} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Cannot reach the server.");
  });

  it("shows the user text as plain text, not as HTML", () => {
    const { container } = render(
      <ChatExchange exchange={exchange({ userText: "<img src=x onerror=alert(1)>" })} />,
    );

    expect(container.querySelector("img")).not.toBeInTheDocument();
    expect(container).toHaveTextContent("<img src=x onerror=alert(1)>");
  });
});
