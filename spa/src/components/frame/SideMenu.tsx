import type { MouseEvent } from "react";
import { focusTitle } from "../../lib/focus";
import { APP_NAME } from "../PageTitle";
import Account, { type AccountProps } from "./Account";
import PageLinks, { type PageLink } from "./PageLinks";
import "./frame.css";

/** The menu of the committee. On a small screen, it is at the top. */
export default function SideMenu({ links, ...account }: AccountProps & { links: PageLink[] }) {
  function skip(event: MouseEvent): void {
    // Not by the address: "#content" would be a new step for the Back button.
    event.preventDefault();
    focusTitle();
  }

  return (
    <header className="menu">
      <a className="menu__skip" href="#content" onClick={skip}>
        Skip to content
      </a>
      <div className="menu__inside">
        <p className="menu__name">{APP_NAME}</p>
        <PageLinks links={links} />
        <Account {...account} showRole />
      </div>
    </header>
  );
}
