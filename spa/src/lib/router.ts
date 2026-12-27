import { useSyncExternalStore } from "react";

/** Every page of the app. docs/ADR.md (ADR-020) says why this is not a library. */
export type Route =
  | { page: "new" }
  | { page: "tickets" }
  | { page: "mine" }
  | { page: "ticket"; id: number }
  | { page: "people" }
  | { page: "unknown" };

export function toRoute(path: string): Route {
  if (path === "/") return { page: "new" };
  if (path === "/tickets") return { page: "tickets" };
  if (path === "/my-tickets") return { page: "mine" };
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

/** Opens a page of the app without loading everything again. Returns the number of the visit. */
export function navigate(address: string): number {
  // The number makes each visit different, so a click on the current page opens it fresh.
  const visit = Date.now();
  const state = { visit };
  const { pathname, search } = window.location;
  // Like a normal link: the same address gives no second step for the Back button.
  if (address === pathname + search) window.history.replaceState(state, "", address);
  else window.history.pushState(state, "", address);
  changed();
  return visit;
}

/** Replaces the current page, so Back does not return to it. Without a visit, like a typed address. */
export function replacePage(path: string): void {
  window.history.replaceState(null, "", path);
  update();
}

/** Changes what is after "?" and stays on the page. Addresses end up in logs: no personal data. */
export function replaceQuery(query: string): void {
  window.history.replaceState(window.history.state, "", window.location.pathname + query);
  update();
}

interface Address {
  path: string;
  /** With its "?", or empty. */
  query: string;
  /** 0 when the address was typed, or opened from outside. A reload keeps the number. */
  visit: number;
}

export function useAddress(): Address {
  const value = useSyncExternalStore(subscribe, () => {
    const state = window.history.state as { visit?: number } | null;
    // One text, because React compares it to find out if something changed.
    return `${state?.visit ?? 0} ${window.location.pathname} ${window.location.search}`;
  });
  // The browser writes a space in an address as %20.
  const [visit, path, query] = value.split(" ");
  return { visit: Number(visit), path, query };
}
