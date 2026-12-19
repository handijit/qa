// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.
//
// TASARIM §6 "Aranan bulunur": a printable record shows "Yazdır" as a visible button, never only in
// "Diğer işlemler". "triggers" tags the active view's menu buttons (`data-qa-more`) and says
// whether a print button is in sight; "items" reads the open menu's items.

type MenuTriggers = { count: number; hasVisiblePrint: boolean };

const inspectMenus = (mode: "triggers" | "items"): MenuTriggers | string[] => {
  const clean = (value: string): string => value.replace(/\s+/g, " ").trim();
  const isShown = (element: Element): boolean => {
    for (
      let node: Element | null = element;
      node !== null && node !== document.body;
      node = node.parentElement
    ) {
      const style = getComputedStyle(node);
      if (
        (node instanceof HTMLElement && node.hidden) ||
        style.display === "none" ||
        style.visibility === "hidden"
      )
        return false;
    }
    const rect = element.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1;
  };
  const labelOf = (element: Element): string =>
    clean(
      element.getAttribute("aria-label") ||
        (element as HTMLElement).innerText ||
        element.textContent ||
        ""
    );

  if (mode === "items") {
    return Array.from(
      document.querySelectorAll('[role="menu"] [role="menuitem"]')
    )
      .filter(isShown)
      .map(labelOf);
  }

  const DIALOG = '[role="dialog"], [role="alertdialog"], dialog[open]';
  const dialogs = Array.from(document.querySelectorAll(DIALOG)).filter(isShown);
  const view: ParentNode = dialogs.at(-1) ?? document;
  const inView = (element: Element): boolean =>
    isShown(element) &&
    (view !== document || element.closest(DIALOG) === null) &&
    element.closest('nav, [role="navigation"], [role="menu"]') === null;

  for (const element of Array.from(document.querySelectorAll("[data-qa-more]")))
    element.removeAttribute("data-qa-more");
  const triggers = Array.from(
    view.querySelectorAll('[aria-haspopup="menu"], [aria-haspopup="true"]')
  ).filter(inView);
  triggers.forEach((trigger, index) =>
    trigger.setAttribute("data-qa-more", String(index))
  );
  const hasVisiblePrint = Array.from(
    view.querySelectorAll('button, a[href], [role="button"], [role="link"]')
  ).some(
    (element) =>
      inView(element) &&
      !element.hasAttribute("aria-haspopup") &&
      /yazdır/iu.test(labelOf(element))
  );
  return { count: triggers.length, hasVisiblePrint };
};

export type { MenuTriggers };
export default inspectMenus;
