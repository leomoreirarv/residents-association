import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import ChatComposer from "../../src/components/ChatComposer.vue";

function setup(props: { disabled?: boolean } = {}) {
  const wrapper = mount(ChatComposer, { props });
  return {
    wrapper,
    textarea: wrapper.get("textarea"),
    button: wrapper.get("button"),
  };
}

describe("ChatComposer", () => {
  it("has a textarea and a send button", () => {
    const { textarea, button } = setup();

    expect(textarea.attributes("aria-label")).toBeTruthy();
    expect(button.text()).toBe("Send");
  });

  it("disables the button while the text is blank", async () => {
    const { textarea, button } = setup();

    expect(button.attributes("disabled")).toBeDefined();

    await textarea.setValue("   ");
    expect(button.attributes("disabled")).toBeDefined();

    await textarea.setValue("Hello");
    expect(button.attributes("disabled")).toBeUndefined();
  });

  it("emits the trimmed text on click and clears the textarea", async () => {
    const { wrapper, textarea, button } = setup();

    await textarea.setValue("  Hello RA  ");
    await button.trigger("click");

    expect(wrapper.emitted("send")).toEqual([["Hello RA"]]);
    expect((textarea.element as HTMLTextAreaElement).value).toBe("");
  });

  it("sends on Enter", async () => {
    const { wrapper, textarea } = setup();

    await textarea.setValue("Hello");
    await textarea.trigger("keydown", { key: "Enter" });

    expect(wrapper.emitted("send")).toEqual([["Hello"]]);
  });

  it("does not send on Shift+Enter, so the user can add a new line", async () => {
    const { wrapper, textarea } = setup();

    await textarea.setValue("Hello");
    await textarea.trigger("keydown", { key: "Enter", shiftKey: true });

    expect(wrapper.emitted("send")).toBeUndefined();
  });

  it("does not send on Enter while an input method is composing text", async () => {
    const { wrapper, textarea } = setup();

    await textarea.setValue("Hello");
    await textarea.trigger("keydown", { key: "Enter", isComposing: true });

    expect(wrapper.emitted("send")).toBeUndefined();
  });

  it("does not send blank text on Enter", async () => {
    const { wrapper, textarea } = setup();

    await textarea.setValue("   ");
    await textarea.trigger("keydown", { key: "Enter" });

    expect(wrapper.emitted("send")).toBeUndefined();
  });

  it("is locked while disabled", async () => {
    const { wrapper, textarea, button } = setup({ disabled: true });

    await textarea.setValue("Hello");
    await textarea.trigger("keydown", { key: "Enter" });

    expect(button.attributes("disabled")).toBeDefined();
    expect(textarea.attributes("disabled")).toBeDefined();
    expect(wrapper.emitted("send")).toBeUndefined();
  });
});
