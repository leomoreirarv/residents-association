/**
 * Moves the keyboard focus to the title of the page. For a control that disappears when somebody
 * presses it: without this, the focus is lost and the next Tab starts at the top.
 */
export function focusTitle(): void {
  // After a session ended, the app is still there but hidden, with its own title.
  const titles = [...document.querySelectorAll("h1")];
  titles.find((title) => !title.closest("[hidden]"))?.focus();
}
