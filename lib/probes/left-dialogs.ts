// Runs inside the page under test; self-contained (see inspect-page.ts).
//
// A dialog that saved and went to another screen is closed before it goes: its tab stays behind with
// all it held, and one left open there is saved a second time. A modal dialog lets nobody press the
// strip, so what is open in a tab come back to was never closed.

type LeftDialog = {
  /** The tab it stands in. */
  tab: string;
  title: string;
};

const leftDialogs = async ({
  waitMs,
}: {
  /** How long a tab come back to may take to draw its dialog. */
  waitMs: number;
}): Promise<LeftDialog[]> => {
  const names = (): HTMLElement[] =>
    Array.from(
      document.querySelectorAll<HTMLElement>(
        ".hd-tab-strip .hd-tab-strip__name"
      )
    );
  const text = (element: Element | null | undefined): string =>
    String(element?.textContent ?? "")
      .replace(/\s+/gu, " ")
      .trim();
  const open = (): Element | undefined =>
    Array.from(
      document.querySelectorAll(
        'dialog[open], [role="dialog"][aria-modal="true"]'
      )
    ).find((dialog) => dialog.getClientRects().length > 0);
  const titleOf = (dialog: Element): string =>
    dialog.getAttribute("aria-label") ??
    text(
      document.getElementById(dialog.getAttribute("aria-labelledby") ?? "") ??
        dialog.querySelector("h1, h2, h3")
    );
  // One open here is where the work stands: nobody has gone anywhere.
  if (open() !== undefined) return [];
  const shown = names().findIndex((name) => name.hasAttribute("aria-current"));
  const found: LeftDialog[] = [];
  for (const [index, name] of names().entries()) {
    if (index === shown) continue;
    name.click();
    const until = Date.now() + waitMs;
    let dialog: Element | undefined;
    do {
      await new Promise((done) => setTimeout(done, 40));
      dialog = open();
    } while (dialog === undefined && Date.now() < until);
    if (dialog !== undefined)
      found.push({ tab: text(name), title: titleOf(dialog) });
  }
  if (names().length > 1) names()[shown]?.click();
  return found;
};

export type { LeftDialog };
export default leftDialogs;
