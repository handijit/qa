import inspectPage from "../probes/inspect-page";
import type { PageInspection } from "../probes/inspect-page";
import isShown from "../probes/is-shown";
import settlePage from "../probes/settle-page";
import type {
  DialogSpec,
  QaConfig,
  QaPage,
  RouteSpec,
  ScreenMatch,
  ScreenOpener,
} from "../types";

/** A screen of the tour: a route, maybe one of its tabs or dialogs. */
type ScreenRef = {
  /** "Route", "Route › Tab" or "Route › Dialog". */
  name: string;
  route: RouteSpec;
  tab?: string;
  dialog?: DialogSpec;
};

const SETTLE = { quietMs: 250, maxMs: 4000 };
const CLICK = { timeout: 5000 };
const ESCAPES = 4;
/** The button that closes a notice on the screen (ui's toast). */
const NOTICE = '[class*="toast__close"] >> nth=0';
/** More notices than one screen can leave. */
const NOTICES = 10;

/** Waits until the page is still (see the probe). */
const settle = async (page: QaPage): Promise<void> => {
  await page.evaluate(settlePage, SETTLE);
};

/** Reads the screen in one pass. */
const inspect = (page: QaPage, config: QaConfig): Promise<PageInspection> =>
  page.evaluate(inspectPage, {
    menuItems: config.rules.menuItems,
    bottomBarItems: config.rules.bottomBarItems,
    primary: config.rules.primary,
    controls: config.buttons.selector,
    shell: config.buttons.shell,
    crumb: config.rules.crumb,
    desktop: config.app.surface === "desktop",
  });

const lower = (value: string): string => value.toLocaleLowerCase("tr-TR");

const same = (a: string, b: string): boolean => lower(a) === lower(b);

// A counted tab or menu item ("Yeni 3", "Bekleyen (12)", "Açık 1.204"): the count changes with
// the data, so a route names the label alone.
const COUNT = /^\s+\(?\d[\d.]*\)?$/u;

/** `actual` is `label` followed by a count badge only; "Yeni müşteri" is not "Yeni". */
const counted = (actual: string, label: string): boolean =>
  lower(actual).startsWith(lower(label)) &&
  COUNT.test(actual.slice(label.length));

// A screen drawn late (its data under load) is read again this many times before its tab or
// menu item counts as missing (3.2.3).
const READS = 8;

/** Clicks the visible item labelled `label` of a tagged list (menu or tabs). */
const clickLabelled = async (
  page: QaPage,
  config: QaConfig,
  list: "menu" | "tabs",
  label: string,
  retry = true
): Promise<void> => {
  let items: PageInspection["menu"] = [];
  let item: PageInspection["menu"][number] | undefined;
  for (let read = 0; read < READS && item === undefined; read += 1) {
    if (read > 0) await settle(page);
    items = (await inspect(page, config))[list];
    item =
      items.find((entry) => same(entry.label, label)) ??
      items.find((entry) => counted(entry.label, label));
  }
  if (item === undefined) {
    const known = items.map((entry) => `"${entry.label}"`).join(", ");
    throw new Error(
      `${list === "menu" ? "Menüde" : "Sekmelerde"} "${label}" yok (görünenler: ${known || "hiçbiri"})`
    );
  }
  const attribute = list === "menu" ? "data-qa-menu" : "data-qa-tab";
  const locator = page.locator(`[${attribute}="${item.index}"]`);
  try {
    await locator.click(CLICK);
  } catch (error) {
    // Drawn anew or hidden after the reading (its counts arrived late): read again and click
    // the new node. One still drawn and unclickable is the failure.
    if (
      !retry ||
      (await page.evaluate(isShown, `[${attribute}="${item.index}"]`))
    )
      throw error;
    await settle(page);
    await clickLabelled(page, config, list, label, false);
    return;
  }
  await settle(page);
};

/** Opens a screen by URL, menu label or function. */
const openWith = async (
  page: QaPage,
  config: QaConfig,
  opener: ScreenOpener,
  baseUrl: string
): Promise<void> => {
  if (typeof opener === "function") await opener(page);
  else if (typeof opener === "string")
    await page.goto(new URL(opener, baseUrl).href);
  else await clickLabelled(page, config, "menu", opener.menu);
  await settle(page);
};

/** The button of ui's discard question that drops what was typed (its `FORM_DISCARD_CONFIRM_TEST_ID`). */
const DISCARD = '[data-testid="ui-form-discard-confirm"]';

/** Closes open dialogs with Escape (a "discard changes?" question takes another one). */
const dismissDialogs = async (
  page: QaPage,
  config: QaConfig
): Promise<void> => {
  const discard = config.rules.discardDialog;
  for (let tries = 0; tries < ESCAPES; tries += 1) {
    if (!(await inspect(page, config)).hasDialog) return;
    // A dirty form asks "Değişiklikler kaydedilmesin mi?"; Escape there keeps editing (as it
    // should for a person), so the closer answers it by its confirm (3.4.2). Since ui 4.30 the main
    // button may be "Kaydet ve kapat": the one that drops is named, and the main one is pressed
    // only in a question without it.
    if (await page.evaluate(isShown, discard)) {
      const named = `${discard} ${DISCARD}`;
      await page
        .locator(
          (await page.evaluate(isShown, named))
            ? named
            : `${discard} [class*="ui-button--primary"]`
        )
        .click(CLICK);
    } else {
      await page.keyboard.press("Escape");
    }
    await settle(page);
  }
};

/** Closes the notices an earlier step left; one whose time runs out meanwhile is closed too. */
const closeNotices = async (page: QaPage): Promise<void> => {
  for (let tries = 0; tries < NOTICES; tries += 1) {
    if ((await page.locator(NOTICE).count()) === 0) return;
    await page
      .locator(NOTICE)
      .click(CLICK)
      .catch(() => undefined);
    await settle(page);
  }
};

/** Brings a screen up from any state: sandbox reset, dialogs closed, route, tab, dialog. */
const reopen = async (
  page: QaPage,
  config: QaConfig,
  screen: ScreenRef,
  baseUrl: string
): Promise<void> => {
  await config.app.reset?.(page);
  await dismissDialogs(page, config);
  await openWith(page, config, screen.route.open, baseUrl);
  if (screen.tab !== undefined)
    await clickLabelled(page, config, "tabs", screen.tab);
  if (screen.dialog !== undefined) {
    await screen.dialog.open(page);
    await settle(page);
  }
};

const matches = (
  value: string,
  expected: string | RegExp | undefined
): boolean =>
  expected === undefined ||
  (typeof expected === "string"
    ? value.includes(expected)
    : expected.test(value));

/** What of `expected` the screen does not show; empty when it matches. */
const screenMismatch = (
  inspection: PageInspection,
  expected: ScreenMatch
): string[] => {
  const misses: string[] = [];
  if (!matches(inspection.url, expected.url))
    misses.push(`adres ${inspection.url}`);
  if (!matches(inspection.heading, expected.heading)) {
    misses.push(`başlık "${inspection.heading}"`);
  }
  if (
    expected.text !== undefined &&
    !inspection.texts.some((unit) => matches(unit.text, expected.text))
  ) {
    misses.push(`metin ${String(expected.text)} yok`);
  }
  return misses;
};

export type { ScreenRef };
export {
  clickLabelled,
  closeNotices,
  dismissDialogs,
  inspect,
  openWith,
  reopen,
  screenMismatch,
  settle,
};
