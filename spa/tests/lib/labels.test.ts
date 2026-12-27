import { describe, expect, it } from "vitest";
import {
  cardTypeLabel,
  preview,
  priorityLabel,
  responsibleLabel,
  roleLabel,
  sentimentLabel,
  statusLabel,
  timeLabel,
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
    expect(responsibleLabel("chair_person")).toBe("Chairperson");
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
    expect(roleLabel("chair_person")).toBe("Chairperson");
    expect(roleLabel("resident")).toBe("Resident");
    expect(statusLabel("under_review")).toBe("Under review");
  });

  it("shows the hour this year, and the year for older dates", () => {
    // Without a Z this is local time, so the test works in every time zone.
    const now = new Date("2026-12-27T12:00:00");
    expect(timeLabel("2026-12-26T09:05:00", now)).toBe("26 Dec, 09:05");
    expect(timeLabel("2025-12-26T09:05:00", now)).toBe("26 Dec 2025");
  });

  it("cuts a long text after 140 characters, but never an emoji in half", () => {
    expect(preview("a".repeat(140))).toBe("a".repeat(140));
    expect(preview("🚰".repeat(141))).toBe(`${"🚰".repeat(140)}…`);
  });
});
