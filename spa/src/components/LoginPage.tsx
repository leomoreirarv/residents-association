import { useEffect, useRef, useState } from "react";
import { LoginError, type AuthClient, type LoginErrorKind } from "../api/authClient";
import type { RenderGoogleButton } from "../api/googleButton";
import { useTheme } from "../lib/theme";
import { APP_NAME } from "./PageTitle";
import "./LoginPage.css";

interface Props {
  auth: Pick<AuthClient, "googleClientId">;
  renderButton: RenderGoogleButton;
  /** Shown above the button, for example after the session ended. */
  notice?: string;
  /** Move the focus to the title. Not on the first load, where the browser decides. */
  focus?: boolean;
  onLogIn: (credential: string) => Promise<void>;
}

const ERROR_MESSAGES: Record<LoginErrorKind, string> = {
  refused: "Google's answer was not accepted. Please try again.",
  not_approved:
    "This Google account is not on the list. Ask the committee to add your email address.",
  too_many: "Too many attempts. Please wait a minute and try again.",
  unavailable: "Cannot log in right now. Please try again.",
};

export default function LoginPage({ auth, renderButton, notice, focus = false, onLogIn }: Props) {
  useTheme("resident");
  const heading = useRef<HTMLHeadingElement>(null);
  const button = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string>();
  // Google keeps the first callback, so it goes through a ref to reach the latest onLogIn.
  const latestOnLogIn = useRef(onLogIn);
  useEffect(() => {
    latestOnLogIn.current = onLogIn;
  });

  useEffect(() => {
    let ignore = false;

    async function logIn(credential: string): Promise<void> {
      setError(undefined);
      try {
        await latestOnLogIn.current(credential);
      } catch (cause) {
        setError(ERROR_MESSAGES[cause instanceof LoginError ? cause.kind : "unavailable"]);
      }
    }

    async function showButton(): Promise<void> {
      try {
        const clientId = await auth.googleClientId();
        if (!ignore && button.current) await renderButton(button.current, clientId, logIn);
      } catch {
        if (!ignore) {
          setError("The Google button could not be loaded. Check your connection and reload the page.");
        }
      }
    }

    void showButton();
    return () => {
      ignore = true;
    };
  }, [auth, renderButton]);

  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);

  useEffect(() => {
    const previous = document.title;
    document.title = `Log in, ${APP_NAME}`;
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <main className="login">
      <p className="login__app">{APP_NAME}</p>
      <h1 ref={heading} tabIndex={-1} className="title" aria-describedby="login-notice">
        Log in
      </h1>
      <p id="login-notice" className="login__notice">
        {notice ?? "Log in with the email address you gave the committee."}
      </p>
      {/* Google fills this in. The height keeps the page from jumping. */}
      <div ref={button} className="login__button" />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </main>
  );
}
