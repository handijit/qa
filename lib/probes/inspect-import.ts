// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.
//
// The import from a file (3.15): app-kit's `ImportWizard` as it stands, and whether a list shows
// a record by its text.

type ImportState = {
  /** Nothing is drawn: the program fell over (a white window). */
  isBlank: boolean;
  /** The wizard's current step, from 0; -1 when no import is on the screen. */
  step: number;
  /** What the wizard says is wrong: the step's problem, then the file's rows with a problem. */
  problems: string[];
  /** 3.16: the preview shows rows the program already has, or changes (app-kit 8.6). */
  isKnown: boolean;
  /** The notices on the screen. */
  notices: string[];
  /** A row of a list holds the text asked for. */
  hasRow: boolean;
  /** What those rows say. */
  rows: string[];
  /** The amounts around the lists (a total, a balance), in the page's order. */
  amounts: string[];
};

const inspectImport = (text: string): ImportState => {
  const read = (element: Element): string =>
    ((element as HTMLElement).innerText ?? String(element.textContent))
      .replace(/\s+/g, " ")
      .trim();
  /** Those on view: a tab kept behind another is in the document too (app-kit 8.35). */
  const all = (selector: string): Element[] =>
    Array.from(document.querySelectorAll(selector)).filter(
      (element) => element.checkVisibility?.() ?? true
    );
  const ROW = 'tbody tr, [role="row"], [role="listitem"], li';
  const rows =
    text === ""
      ? []
      : all(ROW)
          .map(read)
          .filter((line) => line.includes(text));
  const amounts = all("main *")
    .filter(
      (element) =>
        element.children.length === 0 && element.closest(ROW) === null
    )
    .flatMap((element) => read(element).match(/-?\d[\d.]*,\d{2}(?!\d)/g) ?? []);
  const wizard = '[data-testid="record-import"]';
  return {
    isBlank: read(document.body) === "",
    step: all(`${wizard} .hd-wizard__step`).findIndex(
      (step) => step.getAttribute("data-state") === "current"
    ),
    problems: all(
      `${wizard} .hd-wizard__problem, ${wizard} [role="alert"], ${wizard} .hd-record-import__errors li`
    )
      .map(read)
      .filter((line, index, lines) => lines.indexOf(line) === index),
    isKnown: all(`${wizard} .hd-record-import__alike`).length > 0,
    notices: all('[role="status"], [role="alert"]')
      .filter((element) => element.closest(wizard) === null)
      .map(read)
      .filter((line) => line !== ""),
    hasRow: rows.length > 0,
    rows,
    amounts,
  };
};

export type { ImportState };
export default inspectImport;
