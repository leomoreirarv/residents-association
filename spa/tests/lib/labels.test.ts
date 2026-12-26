import { describe, expect, it } from "vitest";
import {
  cardTypeLabel,
  priorityLabel,
  responsibleLabel,
  roleLabel,
  sentimentLabel,
  statusLabel,
} from "../../src/lib/labels";

describe("labels", () => {
  it("names the priorities", () => {
    expect(priorityLabel("high")).toBe("High priority");
    expect(priorityLabel("medium")).toBe("Medium priority");
    expect(priorityLabel("low")).toBe("Low priority");
  });

  it("names the sentiments: low is negative, high is positive", () => {
    expect(sentimentLabel("low")).toBe("Negative");
    expect(sentimentLabel("normal")).toBe("Neutral");
    expect(sentimentLabel("high")).toBe("Positive");
  });

  it("names the people responsible", () => {
    expect(responsibleLabel("chair_person")).toBe("Chair person");
    expect(responsibleLabel("treasurer")).toBe("Treasurer");
    expect(responsibleLabel("secretary")).toBe("Secretary");
  });

  it("names the card types", () => {
    expect(cardTypeLabel("urgent")).toBe("Urgent");
    expect(cardTypeLabel("question")).toBe("Question");
    expect(cardTypeLabel("complaint")).toBe("Complaint");
    expect(cardTypeLabel("general")).toBe("General");
  });

  it("names the roles and the statuses", () => {
    expect(roleLabel("chair_person")).toBe("Chair person");
    expect(roleLabel("committee")).toBe("Committee");
    expect(statusLabel("under_review")).toBe("Under review");
  });
});
