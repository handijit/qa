import countInput from "../probes/count-input";
import type { QaConsoleMessage, QaDialog, QaPage } from "../types";

/** An error the page reported. */
type PageProblem = {
  rule: "error.page" | "error.console" | "error.crash";
  text: string;
};

/** What the runner hears from one page, across its navigations. */
type PageSession = {
  /** Errors since the last `drain`. */
  problems: PageProblem[];
  /** Popups, downloads, file choosers and native dialogs so far: effects outside the DOM. */
  effects: number;
  /** User input counted by the in-page counter. */
  input: { clicks: number; keys: number };
  /** The URL at every counted input. */
  urls: string[];
  /** Returns and forgets the errors so far. */
  drain: () => PageProblem[];
};

const sessions = new WeakMap<QaPage, PageSession>();

/** The page's session: listeners and the input counter, installed once per page. */
const sessionOf = async (page: QaPage): Promise<PageSession> => {
  const known = sessions.get(page);
  if (known !== undefined) return known;
  const session: PageSession = {
    problems: [],
    effects: 0,
    input: { clicks: 0, keys: 0 },
    urls: [],
    drain: () => session.problems.splice(0),
  };
  sessions.set(page, session);
  page.on("pageerror", (error: Error) => {
    session.problems.push({ rule: "error.page", text: error.message });
  });
  page.on("console", (message: QaConsoleMessage) => {
    if (message.type() === "error") {
      session.problems.push({ rule: "error.console", text: message.text() });
    }
  });
  page.on("crash", () => {
    session.problems.push({ rule: "error.crash", text: "page crashed" });
  });
  for (const event of ["popup", "download", "filechooser"]) {
    page.on(event, () => {
      session.effects += 1;
    });
  }
  // A native alert or confirm would block the page until answered.
  page.on("dialog", (dialog: QaDialog) => {
    session.effects += 1;
    dialog.dismiss().catch(() => undefined);
  });
  await page.exposeFunction(
    "__hdQaInput",
    (kind: "click" | "key", amount: number) => {
      if (kind === "click") session.input.clicks += amount;
      else session.input.keys += amount;
      session.urls.push(page.url());
    }
  );
  await page.addInitScript({ content: `(${countInput.toString()})();` });
  await page.evaluate(countInput, undefined);
  return session;
};

export type { PageProblem, PageSession };
export { sessionOf };
