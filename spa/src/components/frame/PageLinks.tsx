import Link from "../Link";

export interface PageLink {
  href: string;
  label: string;
  /** "page": this page. "true": a page inside of it, such as one ticket. */
  current?: "page" | "true";
  onOpen?: () => void;
}

export default function PageLinks({ links, className }: { links: PageLink[]; className?: string }) {
  return (
    <nav className="links" aria-label="Pages">
      {links.map(({ label, current, ...link }) => (
        <Link key={link.href} {...link} className={className} aria-current={current}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
