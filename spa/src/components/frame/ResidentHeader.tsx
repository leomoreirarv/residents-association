import { APP_NAME } from "../PageTitle";
import Account, { type AccountProps } from "./Account";
import PageLinks, { type PageLink } from "./PageLinks";
import "./frame.css";

export default function ResidentHeader({ links, ...account }: AccountProps & { links: PageLink[] }) {
  return (
    <header className="resident-header">
      <Account {...account} />
      <p className="resident-header__name">
        <span className="resident-header__logo" aria-hidden="true"></span>
        {APP_NAME}
      </p>
      <PageLinks links={links} className="button" />
    </header>
  );
}
