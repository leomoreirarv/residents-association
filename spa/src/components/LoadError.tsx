import "./tickets/tickets.css";

export default function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="tickets__failed">
      <p className="tickets__error" role="alert">
        {message}
      </p>
      <button type="button" className="button" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
