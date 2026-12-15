import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import type { TicketClient } from "../src/api/ticketClient";
import App from "../src/App.vue";
import type { TicketResult } from "../src/types";

const result: TicketResult = {
  priority: "low",
  summary: "The garden bench is broken.",
  responsible: "secretary",
  sentiment: "high",
  reply: "That is great to hear!",
};

describe("App", () => {
  it("shows an empty state before the first message", () => {
    const client: TicketClient = { classify: vi.fn() };

    const wrapper = mount(App, { props: { client } });

    expect(wrapper.text()).toContain("Write a message");
  });

  it("sends the message and shows the response underneath the form", async () => {
    const client: TicketClient = { classify: vi.fn().mockResolvedValue(result) };
    const wrapper = mount(App, { props: { client } });

    await wrapper.get("textarea").setValue("The bench is broken");
    await wrapper.get("button").trigger("click");
    await flushPromises();

    expect(client.classify).toHaveBeenCalledWith("The bench is broken");
    const html = wrapper.html();
    expect(html.indexOf("<textarea")).toBeLessThan(html.indexOf("That is great to hear!"));
    expect(wrapper.text()).toContain("That is great to hear!");
    expect(wrapper.text()).not.toContain("Write a message");
  });

  it("shows an error when the API fails", async () => {
    const client: TicketClient = { classify: vi.fn().mockRejectedValue(new Error("boom")) };
    const wrapper = mount(App, { props: { client } });

    await wrapper.get("textarea").setValue("Hello");
    await wrapper.get("button").trigger("click");
    await flushPromises();

    expect(wrapper.get('[role="alert"]').text()).toContain("Something went wrong");
  });
});
