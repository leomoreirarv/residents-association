import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { TicketApiError, type ErrorKind } from "../../../src/api/ticketClient";
import NewTicketPage from "../../../src/components/tickets/NewTicketPage";
import { fakeClient } from "../../fakes";

function setup(submit = vi.fn(), start = "") {
  const onSessionEnded = vi.fn();
  function Parent() {
    const [text, setText] = useState(start);
    return (
      <NewTicketPage
        client={fakeClient({ submit })}
        text={text}
        onTextChange={setText}
        onSessionEnded={onSessionEnded}
      />
    );
  }
  render(<Parent />);
  return { submit, onSessionEnded, user: userEvent.setup() };
}

const button = () => screen.getByRole("button", { name: "Send ticket" });

describe("NewTicketPage", () => {
  it("does not send an empty ticket", async () => {
    const { submit, user } = setup(undefined, "  ");

    expect(button()).toHaveAttribute("aria-disabled", "true");
    await user.click(button());

    expect(submit).not.toHaveBeenCalled();
  });

  it("sends once, and keeps the focus on the button while it waits", async () => {
    const { submit, user } = setup(vi.fn().mockReturnValue(new Promise(() => {})), "Water");
    await user.click(button());

    const sending = screen.getByRole("button", { name: "Sending" });
    await user.click(sending);

    expect(submit).toHaveBeenCalledOnce();
    expect(sending).toHaveFocus();
  });

  it.each([
    ["too_fast", "too fast"],
    ["daily_limit", "try again tomorrow"],
    ["network", "look at your tickets before you send it again"],
    ["unknown", "Look at your tickets before you send it again"],
    ["logged_out", "was not sent, because you were logged out"],
    ["invalid", "was not accepted"],
  ] as [ErrorKind, string][])("explains the error %s and keeps the text", async (kind, message) => {
    const submit = vi.fn().mockRejectedValue(new TicketApiError(kind, "x"));
    const { user, onSessionEnded } = setup(submit, "Water");
    await user.click(button());

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("textbox")).toHaveValue("Water");
    expect(onSessionEnded).toHaveBeenCalledTimes(kind === "logged_out" ? 1 : 0);
  });

  it.each([
    [1799, false],
    [1800, true],
  ])("with %i characters, shows the counter: %s", (length, shown) => {
    setup(undefined, "a".repeat(length));

    expect(screen.queryByText(`${length} of 2000 characters`) !== null).toBe(shown);
  });
});
