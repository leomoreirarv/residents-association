import { useEffect, useState } from "react";

interface Props {
  text: string | false | undefined;
  /** Something worked: "Reply sent.". The committee sees it in green. */
  success?: boolean;
}

/**
 * A short message that is not an error: "Loading tickets", "Reply sent.".
 * Many screen readers only hear a change of the text. So the line is always on the page, and it
 * starts empty.
 */
export default function StatusLine({ text, success = false }: Props) {
  const [shown, setShown] = useState<Props["text"]>();
  useEffect(() => setShown(text), [text]);

  return (
    <p className={success ? "note note--success" : "note"} role="status">
      {shown}
    </p>
  );
}
