import { focusTitle } from "../lib/focus";

interface Props {
  message: string;
  /** Without it there is no button, because trying again cannot help. */
  onRetry?: () => void;
}

export default function LoadError({ message, onRetry }: Props) {
  function retry(): void {
    focusTitle(); // the button is about to disappear
    onRetry?.();
  }

  return (
    <div className="form">
      <p className="error" role="alert">
        {message}
      </p>
      {onRetry && (
        <div>
          <button type="button" className="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
