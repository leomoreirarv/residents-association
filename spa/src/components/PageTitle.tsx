import { useEffect, useRef, type ReactNode } from "react";
import { hasMoved } from "../lib/router";

export const APP_NAME = "Residents Association";

interface Props {
  /** For the browser tab. */
  title: string;
  className?: string;
  /** Take the focus in any case, for a page that comes without a new address. */
  focus?: boolean;
  /** When the heading is more than the title. */
  children?: ReactNode;
}

/** The h1. After a click on a link it gets the focus, so a screen reader hears the new page. */
export default function PageTitle({ title, className = "title", focus = false, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focus || hasMoved()) heading.current?.focus();
  }, [focus]);

  useEffect(() => {
    document.title = `${title}, ${APP_NAME}`;
  }, [title]);

  return (
    <h1 ref={heading} tabIndex={-1} className={className}>
      {children ?? title}
    </h1>
  );
}
