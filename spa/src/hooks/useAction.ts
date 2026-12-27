import { useState } from "react";
import { ticketErrorMessage } from "../lib/ticketErrors";

/** For a form: says if the action is running, and keeps its error message. */
export function useAction(messageFor: (cause: unknown) => string = ticketErrorMessage) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  /** Returns false when the action failed. */
  async function start(action: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      return true;
    } catch (cause) {
      setError(messageFor(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, start };
}
