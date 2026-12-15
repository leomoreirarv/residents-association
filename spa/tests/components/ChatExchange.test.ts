import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import ChatExchange from "../../src/components/ChatExchange.vue";
import type { Exchange } from "../../src/composables/useChat";

function exchange(overrides: Partial<Exchange> = {}): Exchange {
  return { id: 1, userText: "Water in the car park", status: "pending", ...overrides };
}

describe("ChatExchange", () => {
  it("shows what the user wrote", () => {
    const wrapper = mount(ChatExchange, { props: { exchange: exchange() } });

    expect(wrapper.text()).toContain("Water in the car park");
  });

  it("shows a waiting message while pending", () => {
    const wrapper = mount(ChatExchange, { props: { exchange: exchange() } });

    expect(wrapper.text()).toContain("Classifying");
  });

  it("shows the reply, the summary and the labels when done", () => {
    const wrapper = mount(ChatExchange, {
      props: {
        exchange: exchange({
          status: "done",
          result: {
            priority: "high",
            summary: "Water leak in the car park.",
            responsible: "chair_person",
            sentiment: "low",
            reply: "I am sorry to hear about this experience.",
          },
        }),
      },
    });

    const text = wrapper.text();
    expect(text).toContain("I am sorry to hear about this experience.");
    expect(text).toContain("Water leak in the car park.");
    expect(text).toContain("High priority");
    expect(text).toContain("Negative");
    expect(text).toContain("Chair person");
  });

  it("marks the priority badge so it can be styled", () => {
    const wrapper = mount(ChatExchange, {
      props: {
        exchange: exchange({
          status: "done",
          result: {
            priority: "medium",
            summary: "s",
            responsible: "treasurer",
            sentiment: "normal",
            reply: "r",
          },
        }),
      },
    });

    expect(wrapper.find('[data-priority="medium"]').exists()).toBe(true);
    expect(wrapper.find('[data-sentiment="normal"]').exists()).toBe(true);
  });

  it("shows the error as an alert", () => {
    const wrapper = mount(ChatExchange, {
      props: { exchange: exchange({ status: "error", error: "Cannot reach the server." }) },
    });

    const alert = wrapper.get('[role="alert"]');
    expect(alert.text()).toContain("Cannot reach the server.");
  });

  it("shows the user text as plain text, not as HTML", () => {
    const wrapper = mount(ChatExchange, {
      props: { exchange: exchange({ userText: "<img src=x onerror=alert(1)>" }) },
    });

    expect(wrapper.find("img").exists()).toBe(false);
    expect(wrapper.text()).toContain("<img src=x onerror=alert(1)>");
  });
});
