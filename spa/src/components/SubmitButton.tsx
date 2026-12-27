import type { MouseEvent } from "react";

interface Props {
  children: string;
  /** Shown while the form is sending, for example "Sending". */
  busyLabel: string;
  busy: boolean;
  /** The form is not complete yet. */
  off?: boolean;
  className?: string;
}

/**
 * Sends a form. It uses aria-disabled, not disabled: a disabled button loses the keyboard focus,
 * and that would happen each time somebody presses it.
 */
export default function SubmitButton(props: Props) {
  const { children, busyLabel, busy, off = false, className = "button-main" } = props;

  function onClick(event: MouseEvent): void {
    if (busy || off) event.preventDefault();
  }

  return (
    <button type="submit" className={className} aria-disabled={busy || off} onClick={onClick}>
      {busy ? busyLabel : children}
    </button>
  );
}
