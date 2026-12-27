import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { AuthClient } from "../api/authClient";
import type { RenderGoogleButton } from "../api/googleButton";
import { focusTitle } from "../lib/focus";
import { replacePage } from "../lib/router";
import type { User } from "../types";
import LoginPage from "./LoginPage";
import "./AuthGate.css";

export interface Session {
  user: User;
  /** Call this when the API answers 401. */
  onSessionEnded: () => void;
  /** Call this when the role of the user changed. */
  onUserChanged: () => void;
}

interface Props {
  auth: AuthClient;
  renderButton: RenderGoogleButton;
  children: (session: Session) => ReactNode;
}

type State =
  | { status: "checking" }
  | { status: "failed" }
  | { status: "logged_out"; byButton?: boolean }
  | { status: "logged_in" | "expired"; user: User };

/** Shows the login page or the app. This is for the user only: the API does the real check. */
export default function AuthGate({ auth, renderButton, children }: Props) {
  const [state, setState] = useState<State>({ status: "checking" });
  const [logOutFailed, setLogOutFailed] = useState(false);
  const justLoggedIn = useRef(false);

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

  useEffect(() => {
    if (state.status !== "logged_in" || !justLoggedIn.current) return;
    justLoggedIn.current = false;
    focusTitle(); // the login button is gone
  }, [state]);

  const onSessionEnded = useCallback(() => {
    setState((current) =>
      current.status === "logged_in" ? { status: "expired", user: current.user } : current,
    );
  }, []);

  const onUserChanged = useCallback(() => {
    // When this fails, the page keeps the old role until the next visit. The API is not affected.
    void auth.me().then(
      (user) => user && setState({ status: "logged_in", user }),
      () => undefined,
    );
  }, [auth]);

  async function logIn(credential: string): Promise<void> {
    const user = await auth.logIn(credential);
    justLoggedIn.current = true;
    setState({ status: "logged_in", user });
  }

  async function logOut(): Promise<void> {
    setLogOutFailed(false);
    try {
      await auth.logOut();
      // The next person must not start on the last page of this one.
      replacePage("/");
      setState({ status: "logged_out", byButton: true });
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
  if (state.status === "logged_out") {
    return (
      <LoginPage
        auth={auth}
        renderButton={renderButton}
        focus={state.byButton}
        onLogIn={logIn}
      />
    );
  }

  const expired = state.status === "expired";
  return (
    <>
      {expired && (
        <LoginPage
          auth={auth}
          renderButton={renderButton}
          notice="Please log in again to continue."
          focus
          onLogIn={logIn}
        />
      )}
      {/* Hidden, not removed, so an unfinished text is still there after the same person logs in. */}
      <div key={state.user.email} hidden={expired}>
        <div className="gate__bar">
          {logOutFailed && (
            <span className="error" role="alert">
              Log out failed. Please try again.
            </span>
          )}
          <span className="gate__email">{state.user.email}</span>
          <button type="button" className="button gate__logout" onClick={logOut}>
            Log out
          </button>
        </div>
        {children({ user: state.user, onSessionEnded, onUserChanged })}
      </div>
    </>
  );
}
