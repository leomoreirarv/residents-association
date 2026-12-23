import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { AuthClient, User } from "../api/authClient";
import LoginForm from "./LoginForm";
import "./AuthGate.css";

interface Props {
  auth: AuthClient;
  /** Renders the app. Call onSessionEnded when the API answers 401. */
  children: (onSessionEnded: () => void) => ReactNode;
}

type State =
  | { status: "checking" }
  | { status: "failed" }
  | { status: "logged_out" }
  | { status: "logged_in" | "expired"; user: User };

/** Shows the login form or the app. This is for the user only: the API does the real check. */
export default function AuthGate({ auth, children }: Props) {
  const [state, setState] = useState<State>({ status: "checking" });
  const [logOutFailed, setLogOutFailed] = useState(false);

  useEffect(() => {
    let ignore = false;
    auth
      .me()
      .then((user): State => (user ? { status: "logged_in", user } : { status: "logged_out" }))
      .catch((): State => ({ status: "failed" }))
      .then((next) => {
        if (!ignore) setState(next);
      });
    return () => {
      ignore = true;
    };
  }, [auth]);

  const onSessionEnded = useCallback(() => {
    setState((current) =>
      current.status === "logged_in" ? { status: "expired", user: current.user } : current,
    );
  }, []);

  async function logIn(name: string, password: string): Promise<void> {
    setState({ status: "logged_in", user: await auth.logIn(name, password) });
  }

  async function logOut(): Promise<void> {
    setLogOutFailed(false);
    try {
      await auth.logOut();
      setState({ status: "logged_out" });
    } catch {
      setLogOutFailed(true);
    }
  }

  if (state.status === "checking") return null;
  if (state.status === "failed") {
    return (
      <p className="gate__message" role="alert">
        Cannot reach the server. Please reload the page.
      </p>
    );
  }
  if (state.status === "logged_out") return <LoginForm onLogIn={logIn} />;

  const expired = state.status === "expired";
  return (
    <>
      {expired && <LoginForm notice="Please log in again to continue." onLogIn={logIn} />}
      {/* Hidden, not removed, so the conversation is still there after the same person logs in. */}
      <div key={state.user.name} hidden={expired}>
        <div className="gate__bar">
          {logOutFailed && <span role="alert">Log out failed. Please try again.</span>}
          <span>{state.user.name}</span>
          <button type="button" className="gate__logout" onClick={logOut}>
            Log out
          </button>
        </div>
        {children(onSessionEnded)}
      </div>
    </>
  );
}
