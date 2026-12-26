/** The part of Google's script that we use. */
interface GoogleId {
  initialize(options: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}

declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const SCRIPT_URL = "https://accounts.google.com/gsi/client";

let loading: Promise<GoogleId> | undefined;

function loadGoogle(): Promise<GoogleId> {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.google ? resolve(window.google.accounts.id) : reject(new Error("No Google API."));
    script.onerror = () => reject(new Error("Google's script could not be loaded."));
    document.head.append(script);
  }).catch((error: unknown) => {
    loading = undefined; // so that the next try loads it again
    throw error;
  });
  return loading;
}

/** Port: draws a login button in the element. The callback gets Google's ID token. */
export type RenderGoogleButton = (
  parent: HTMLElement,
  clientId: string,
  onCredential: (credential: string) => void,
) => Promise<void>;

/** Google draws the button itself, in an iframe. We cannot style it beyond these options. */
export const renderGoogleButton: RenderGoogleButton = async (parent, clientId, onCredential) => {
  const google = await loadGoogle();
  google.initialize({
    client_id: clientId,
    callback: ({ credential }) => onCredential(credential),
  });
  parent.replaceChildren();
  google.renderButton(parent, { theme: "filled_black", size: "large", text: "signin_with" });
};
