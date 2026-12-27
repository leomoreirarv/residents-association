import type { ComponentProps, MouseEvent } from "react";
import { navigate } from "../lib/router";

interface Props extends Omit<ComponentProps<"a">, "onClick"> {
  href: string;
  /** Called before the page changes. Not for a new tab. */
  onOpen?: () => void;
}

/** A real link to a page of the app. New tab, copy address and so on work as usual. */
export default function Link({ href, onOpen, ...props }: Props) {
  function onClick(event: MouseEvent): void {
    // Only a plain click. With a key, the browser opens a new tab or window.
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onOpen?.();
    navigate(href);
  }

  return <a {...props} href={href} onClick={onClick} />;
}
