/** Always on the page, and only the text changes. Many screen readers miss it otherwise. */
export default function Loading({ text }: { text: string | false }) {
  return (
    <p className="note" role="status">
      {text}
    </p>
  );
}
