// Runs inside the page under test; self-contained (see inspect-page.ts).

/** Whether an element matching `selector` is on screen (an open `<dialog>` or a drawn box). */
const isShown = (selector: string): boolean => {
  const element = document.querySelector(selector);
  if (element === null) return false;
  if (element instanceof HTMLDialogElement) return element.open;
  return element.getClientRects().length > 0;
};

export default isShown;
