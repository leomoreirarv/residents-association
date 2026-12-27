import { useSyncExternalStore } from "react";

/** Every page of the app. docs/ADR.md (ADR-020) says why this is not a library. */
export type Route =
  | { page: "new" }
  | { page: "tickets" }
  | { page: "ticket"; id: number }
  | { page: "people" }
  | { page: "unknown" };

export function toRoute(path: string): Route {
  if (path === "/") return { page: "new" };
  if (path === "/tickets") return { page: "tickets" };
  if (path === "/people") return { page: "people" };
  const ticket = /^\/tickets\/([1-9]\d{0,14})$/.exec(path);
  return ticket ? { page: "ticket", id: Number(ticket[1]) } : { page: "unknown" };
}

export const ticketPath = (id: number): string => `/tickets/${id}`;

const listeners = new Set<() => void>();
let moved = false;

function update(): void {
  listeners.forEach((listener) => listener());
}

function changed(): void {
  moved = true;
  update();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", changed);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("popstate", changed);
  };
}

/** False until somebody follows a link. Before that, the browser decides about the focus. */
export const hasMoved = (): boolean => moved;

/** Opens a page of the app without loading everything again. */
export function navigate(path: string): void {
  // The number makes each visit different, so a click on the current page opens it fresh.
  const state = { visit: Date.now() };
  // Like a normal link: the same address gives no second step for the Back button.
  if (path === window.location.pathname) window.history.replaceState(state, "", path);
  else window.history.pushState(state, "", path);
  changed();
}

/** Replaces the current page, so Back does not return to it. Without a visit, like a typed address. */
export function replacePage(path: string): void {
  window.history.replaceState(null, "", path);
  update();
}

interface Address {
  path: string;
  /** 0 when the address was typed, or opened from outside. A reload keeps the number. */
  visit: number;
}

export function useAddress(): Address {
  const value = useSyncExternalStore(subscribe, () => {
    const state = window.history.state as { visit?: number } | null;
    return `${state?.visit ?? 0} ${window.location.pathname}`;
  });
  const space = value.indexOf(" ");
  return { visit: Number(value.slice(0, space)), path: value.slice(space + 1) };
}
