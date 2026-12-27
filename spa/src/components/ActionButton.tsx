interface Props {
  children: string;
  className?: string;
  /** It would do nothing now. aria-disabled and not disabled, so it keeps the keyboard focus. */
  off?: boolean;
  onClick: () => void;
}

/** A button that does something at once. For sending a form, use SubmitButton. */
export default function ActionButton({ children, className = "button", off = false, onClick }: Props) {
  return (
    <button
      type="button"
      className={className}
      aria-disabled={off}
      onClick={() => {
        if (!off) onClick();
      }}
    >
      {children}
    </button>
  );
}
