export default function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="form">
      <p className="error" role="alert">
        {message}
      </p>
      <div>
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      </div>
    </div>
  );
}
