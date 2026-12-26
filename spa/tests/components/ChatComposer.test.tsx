import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ChatComposer from "../../src/components/ChatComposer";

function setup(props: { disabled?: boolean } = {}) {
  const onSend = vi.fn();
  render(<ChatComposer onSend={onSend} {...props} />);
  return {
    onSend,
    user: userEvent.setup(),
    textarea: screen.getByRole("textbox", { name: "Your message" }),
    button: screen.getByRole("button", { name: "Send" }),
  };
}

describe("ChatComposer", () => {
  it("has a textarea and a send button", () => {
    const { textarea, button } = setup();

    expect(textarea).toHaveAccessibleName();
    expect(button).toHaveTextContent("Send");
  });

  it("disables the button while the text is blank", async () => {
    const { user, textarea, button } = setup();

    expect(button).toBeDisabled();

    await user.type(textarea, "   ");
    expect(button).toBeDisabled();

    await user.type(textarea, "Hello");
    expect(button).toBeEnabled();
  });

  it("sends the trimmed text on click and clears the textarea", async () => {
    const { user, onSend, textarea, button } = setup();

    await user.type(textarea, "  Hello RA  ");
    await user.click(button);

    expect(onSend).toHaveBeenCalledExactlyOnceWith("Hello RA");
    expect(textarea).toHaveValue("");
  });

  it("sends on Enter", async () => {
    const { user, onSend, textarea } = setup();

    await user.type(textarea, "Hello{Enter}");

    expect(onSend).toHaveBeenCalledExactlyOnceWith("Hello");
  });

  it("does not send on Shift+Enter, so the user can add a new line", async () => {
    const { user, onSend, textarea } = setup();

    await user.type(textarea, "Hello{Shift>}{Enter}{/Shift}");

    expect(onSend).not.toHaveBeenCalled();
    expect(textarea).toHaveValue("Hello\n");
  });

  it("does not send on Enter while an input method is composing text", async () => {
    const { user, onSend, textarea } = setup();
    await user.type(textarea, "Hello");

    // user-event cannot set isComposing, so fire the event by hand.
    const event = new KeyboardEvent("keydown", {
      key: "Enter",
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    textarea.dispatchEvent(event);

    expect(onSend).not.toHaveBeenCalled();
  });

  it("does not send blank text on Enter", async () => {
    const { user, onSend, textarea } = setup();

    await user.type(textarea, "   {Enter}");

    expect(onSend).not.toHaveBeenCalled();
  });

  it("stops at 2000 characters and shows the count near the limit", async () => {
    const { user, textarea } = setup();
    expect(screen.queryByText(/characters/)).not.toBeInTheDocument();

    await user.click(textarea);
    await user.paste("a".repeat(2100));

    expect(textarea).toHaveValue("a".repeat(2000));
    expect(screen.getByText("2000 of 2000 characters")).toBeInTheDocument();
  });

  it("is locked while disabled", () => {
    const { onSend, textarea, button } = setup({ disabled: true });

    expect(button).toBeDisabled();
    expect(textarea).toBeDisabled();
    expect(onSend).not.toHaveBeenCalled();
  });
});
