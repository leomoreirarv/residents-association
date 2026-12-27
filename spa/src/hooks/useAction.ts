import { useState } from "react";
import { ticketErrorMessage } from "../lib/ticketErrors";

/** For a form: says if the action is running or done, and keeps its error message. */
export function useAction(messageFor: (cause: unknown) => string = ticketErrorMessage) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  /** Returns false when the action failed. */
  async function start(action: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    setDone(false);
    try {
      await action();
      setDone(true);
      return true;
    } catch (cause) {
      setError(messageFor(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  /** Call it when the person changes the form: "Reply sent." is about the text before. */
  const clearDone = (): void => setDone(false);

  return { busy, error, done, start, clearDone };
}
