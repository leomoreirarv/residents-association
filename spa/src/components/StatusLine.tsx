import { useEffect, useState } from "react";

/**
 * A short message that is not an error: "Loading tickets", "Reply sent.".
 * Many screen readers only hear a change of the text. So the line is always on the page, and it
 * starts empty.
 */
export default function StatusLine({ text }: { text: string | false }) {
  const [shown, setShown] = useState<string | false>(false);
  useEffect(() => setShown(text), [text]);

  return (
    <p className="note" role="status">
      {shown}
    </p>
  );
}
