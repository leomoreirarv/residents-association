import { timeLabel } from "../../lib/labels";

export interface Entry {
  who: string;
  /** What they did: "sent the ticket". */
  what: string;
  at: string;
  text?: string;
}

/** Oldest first. Entries of the same moment keep their order. */
export function byTime(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** What happened to a ticket, oldest first. It is not a chat: no sides and no bubbles. */
export default function Timeline({ entries }: { entries: Entry[] }) {
  return (
    <ol className="panel timeline" aria-label="Timeline">
      {entries.map(({ who, what, at, text }, index) => (
        // Entries are only ever added at the end, so the index is a stable key.
        <li key={index} className="timeline__entry">
          <p className="meta">
            <strong className="timeline__who">{who}</strong> {what},{" "}
            <time dateTime={at}>{timeLabel(at)}</time>
          </p>
          {/* React escapes the text, so it is never shown as HTML. */}
          {text && <p className="written">{text}</p>}
        </li>
      ))}
    </ol>
  );
}
