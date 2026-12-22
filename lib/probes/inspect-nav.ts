// Runs inside the page under test; self-contained (see inspect-page.ts).
//
// TASARIM §2: every screen has a Back button that walks the history,
// disabled on its first screen, and a crumb is a link without an arrow.

/** The selectors the probe reads. */
type NavOptions = {
  /** Back of the screen (app-kit: `[data-qa-back]`). */
  back: string;
  /** A crumb trail. */
  crumb: string;
  /** The section list of Ayarlar. */
  settings: string;
  /** The names a section of Ayarlar may have; the company's own section may have another. */
  settingsNames: readonly string[];
};

type NavInspection = {
  /** Back on screen, and whether it is disabled; null when there is none. */
  back: { disabled: boolean } | null;
  /** The crumb's text when it carries an arrow (an icon or ←, ‹, «); null otherwise. */
  crumbArrow: string | null;
  /** The sections of Ayarlar that are not on its closed list. */
  unknownSections: readonly string[];
  /** Whether a dialog is open: the screen's own Back is then behind it. */
  hasDialog: boolean;
};

const inspectNav = ({
  back,
  crumb,
  settings,
  settingsNames,
}: NavOptions): NavInspection => {
  // Inside the body: Playwright sends only the function into the page.
  const ARROW = /[←‹«⟵⇐]/u;
  const isShown = (element: Element): boolean => {
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    for (
      let node: Element | null = element;
      node !== null && node !== document.body;
      node = node.parentElement
    ) {
      const style = getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden")
        return false;
    }
    return true;
  };
  const button = Array.from(document.querySelectorAll(back)).find(isShown);
  const trail = Array.from(document.querySelectorAll(crumb)).find(isShown);
  let crumbArrow: string | null = null;
  if (trail !== undefined) {
    const text = String(trail.textContent).replace(/\s+/g, " ").trim();
    const icon = Array.from(trail.querySelectorAll("svg, img")).some(isShown);
    if (icon || ARROW.test(text)) crumbArrow = text;
  }
  const list = Array.from(document.querySelectorAll(settings)).find(isShown);
  const unknownSections = Array.from(
    list?.querySelectorAll("button, a") ?? []
  ).flatMap((section) => {
    if (section.getAttribute("data-section") === "company") return [];
    const name = String(section.textContent).replace(/\s+/g, " ").trim();
    return settingsNames.includes(name) ? [] : [name];
  });
  return {
    back:
      button === undefined
        ? null
        : {
            disabled:
              (button as HTMLButtonElement).disabled === true ||
              button.getAttribute("aria-disabled") === "true",
          },
    crumbArrow,
    unknownSections,
    hasDialog:
      document.querySelector(
        'dialog[open], [role="dialog"][aria-modal="true"]'
      ) !== null,
  };
};

export type { NavInspection, NavOptions };
export default inspectNav;
