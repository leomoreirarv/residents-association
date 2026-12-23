import { useState, type FormEvent } from "react";
import { LoginError, type LoginErrorKind } from "../api/authClient";
import "./LoginForm.css";

interface Props {
  /** Shown above the fields, for example after the session ended. */
  notice?: string;
  onLogIn: (name: string, password: string) => Promise<void>;
}

const ERROR_MESSAGES: Record<LoginErrorKind, string> = {
  wrong: "Wrong name or password.",
  too_many: "Too many attempts. Please wait a minute and try again.",
  unavailable: "Cannot log in right now. Please try again.",
};

export default function LoginForm({ notice, onLogIn }: Props) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [isSending, setIsSending] = useState(false);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setIsSending(true);
    setError(undefined);
    try {
      await onLogIn(name, password);
    } catch (cause) {
      setError(ERROR_MESSAGES[cause instanceof LoginError ? cause.kind : "unavailable"]);
      setPassword("");
      setIsSending(false);
    }
  }

  return (
    <form className="login" onSubmit={submit}>
      <h1 className="login__title">RA Assistant</h1>
      {notice && <p className="login__notice">{notice}</p>}
      <label className="login__field">
        Name
        <input
          autoComplete="username"
          autoCapitalize="none"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="login__field">
        Password
        <input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {error && (
        <p className="login__error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="login__submit" disabled={isSending}>
        Log in
      </button>
    </form>
  );
}
