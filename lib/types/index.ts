// The shared types of the package. Type-only: no behaviour, left out of coverage.
import type { EngineRef } from "./engine-ref";

/** A finding's weight, as in TASARIM.md section 12 (Kritik, Yüksek, Orta, Düşük). */
type Severity = "critical" | "high" | "medium" | "low";

/** The check families of TASARIM.md section 12. */
type CheckId =
  | "tour"
  | "layout"
  | "overflow"
  | "button"
  | "task"
  | "text"
  | "format"
  | "menu"
  | "primary"
  | "error"
  | "diff"
  | "link"
  | "nav"
  | "form"
  | "import"
  | "contrast"
  | "list";

/** A colour scheme the screens are checked in. */
type Theme = "light" | "dark";

/** A window or page size. */
type Viewport = {
  /** Width in CSS pixels. */
  width: number;
  /** Height in CSS pixels. */
  height: number;
};

/** Where a finding was seen: one screen at one size and theme. */
type Place = {
  /** The screen's name: route, then tab or dialog, joined by " › ". */
  screen: string;
  /** "1280x800" style, when the finding depends on the size. */
  viewport?: string;
  /** The theme, when the finding depends on it. */
  theme?: Theme;
};

/** One problem the gates found. */
type Finding = Place & {
  /** The check family. */
  check: CheckId;
  /** The rule within the family, e.g. "overflow.page" or "text.forbidden". */
  rule: string;
  /** The weight of the rule (TASARIM.md section 12). */
  severity: Severity;
  /** What is wrong, in the report's language (Turkish). */
  message: string;
  /** The element, text or value concerned. */
  target?: string;
  /** Measurements that explain it (not part of its identity). */
  detail?: string;
  /** Every other place the same finding was seen ("1280x800/dark"). */
  alsoIn?: string[];
};

/**
 * The part of a Playwright `Locator` the gates use. A real `Locator` satisfies it.
 */
type QaLocator = {
  click(options?: { timeout?: number }): Promise<void>;
  hover(options?: { timeout?: number }): Promise<void>;
  fill(value: string, options?: { timeout?: number }): Promise<void>;
  /** How many elements match now (0: the tagged node went away). */
  count(): Promise<number>;
};

/** A native `alert` / `confirm` / `prompt`, as Playwright reports it. */
type QaDialog = { dismiss(): Promise<void>; message(): string };

/** A browser console message, as Playwright reports it. */
type QaConsoleMessage = { type(): string; text(): string };

/**
 * The part of a Playwright `Page` the gates use; a real `Page` (browser or Electron window)
 * satisfies it, so the package needs no Playwright import of its own.
 */
type QaPage = {
  url(): string;
  goto(url: string): Promise<unknown>;
  evaluate<R, A>(fn: (arg: A) => R | Promise<R>, arg: A): Promise<R>;
  screenshot(options: {
    path: string;
    fullPage?: boolean;
    scale?: "css" | "device";
  }): Promise<unknown>;
  setViewportSize(size: Viewport): Promise<unknown>;
  emulateMedia(options: { colorScheme: Theme }): Promise<unknown>;
  locator(selector: string): QaLocator;
  keyboard: { press(key: string): Promise<void> };
  /** The pointer: the tour moves it off the page before every shot (3.9.5). */
  mouse: { move(x: number, y: number): Promise<void> };
  exposeFunction(
    name: string,
    fn: (...args: never[]) => unknown
  ): Promise<unknown>;
  addInitScript(script: { content: string }): Promise<unknown>;
  /**
   * Subscribes to a page event ("pageerror", "console", "dialog", "crash", "popup",
   * "download", "filechooser").
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Playwright's `on` is one overload per event literal; only `any` accepts them all structurally.
  on(event: any, listener: (payload: any) => void): unknown;
};

/** How a screen is opened. */
type ScreenOpener =
  string | { menu: string } | ((page: QaPage) => Promise<void>);

/** What a screen looks like once it is open: every given part must match. */
type ScreenMatch = {
  /** The page URL (a string is a substring). */
  url?: string | RegExp;
  /** The main heading (the first level-1 heading, else the first heading). */
  heading?: string | RegExp;
  /** A text somewhere on the visible page. */
  text?: string | RegExp;
};

/** A dialog or drawer opened from a screen. */
type DialogSpec = {
  /** The dialog's name in the report. */
  name: string;
  /** Opens it on its screen. */
  open: (page: QaPage) => Promise<void>;
};

/** A screen of the product. */
type RouteSpec = {
  /** The screen's name in the report, usually its menu label. */
  name: string;
  /** A URL (relative to `app.url` or the current page), a menu label, or a function. */
  open: ScreenOpener;
  /** The tab labels (role "tab") to visit on this screen, besides the first. */
  tabs?: string[];
  /** The dialogs to open from this screen. */
  dialogs?: DialogSpec[];
  /**
   * 3.24: rules this screen, its tabs or dialogs are known to break, on purpose (a screen that shows a
   * file's raw header: `["text.raw-key"]`). They are no findings; one that is not met any more is
   * (`tour.expected-missing`), so the exception does not outlive its reason.
   */
  expect?: string[];
};

/** A scripted user task with a click budget (TASARIM.md section 12, görev testi). */
type TaskSpec = {
  /** The task's name, e.g. "G1 Araç kabul". */
  name: string;
  /** The most clicks and keystrokes a user may need. */
  budget: { clicks: number; keys?: number };
  /** The screen the task starts on: a route name, or an opener. Default: the current screen. */
  start?: string | ScreenOpener;
  /** Performs the task as a user would. */
  run: (page: QaPage) => Promise<void>;
  /** Where the task must end. */
  end?: ScreenMatch;
  /** URL patterns the task may visit; any other URL on the way is a finding. */
  within?: (string | RegExp)[];
};

/** A forbidden word with the word the user knows. */
type TermRule = {
  /** The pattern; a string matches as a whole word, ignoring case. */
  pattern: string | RegExp;
  /** The word to use instead, shown in the report. */
  instead?: string;
};

/** A value format: values found by `find` must match `valid` whole. */
type FormatRule = {
  /** The rule's id, e.g. "money". */
  id: string;
  /** The rule's name in the report, e.g. "Para". */
  label: string;
  /** Finds candidate values in a text (global flag implied). */
  find: RegExp;
  /** The correct form of a whole value. */
  valid: RegExp;
  /** The correct form shown in the report, e.g. "1.234,56 TL". */
  example: string;
};

/** Changes the colour scheme; the default emulates the media query and sets `data-theme`. */
type ThemeSetter = (page: QaPage, theme: Theme) => Promise<void>;
/** Changes the window size; the default is `page.setViewportSize`. */
type ViewportSetter = (page: QaPage, viewport: Viewport) => Promise<void>;

/** The product under test and how the gates drive it. */
type AppSpec = {
  /** The product's name in the report. */
  name: string;
  /** "desktop" (Electron) or "web"; decides the default viewports (TASARIM.md section 10). */
  surface: "desktop" | "web";
  /** The base URL relative routes resolve against. Default: the page's URL at start. */
  url?: string;
  /** See `ThemeSetter`. */
  setTheme?: ThemeSetter;
  /** See `ViewportSetter`. */
  setViewport?: ViewportSetter;
  /** Brings the sandbox back to its start state; runs before every sentinel click and task. */
  reset?: (page: QaPage) => Promise<void>;
  /**
   * The count of effects outside the page so far (a desktop program's native save, open or
   * message box from main): a click that raises it has an effect. `electronHooks` gives it.
   */
  nativeEffects?: (page: QaPage) => Promise<number>;
  /**
   * 3.15: the file the next open dialog of main answers with, for the `imports` phase.
   * `electronHooks` gives it.
   */
  pickFile?: (page: QaPage, path: string) => Promise<void>;
  /**
   * 3.24: for the `lists` phase: from now on the program's lists are answered at most `limit` rows long
   * (`null`: as they are); returns the lists cut since the last call. `electronHooks` gives it.
   */
  limitLists?: (page: QaPage, limit: number | null) => Promise<CutList[]>;
};

/** A list answered shorter than it is. */
type CutList = {
  /** The channel that answered. */
  channel: string;
  /** The rows the page has. */
  shown: number;
  /** The rows there are. */
  total: number;
};

/** A field of an import, as engine-kit's `transfer.import.kinds` answers it. */
type ImportFieldSpec = {
  key: string;
  label: string;
  /** The field's kind ("text", "money", "date"…). */
  type: string;
  required: boolean;
};

/** A kind of record the program imports from a file. */
type ImportKindSpec = {
  /** The record's channel base ("party.account"). */
  kind: string;
  /** Its name on the import's page ("Müşteriler"). */
  label: string;
  fields: ImportFieldSpec[];
};

/** 3.15: how the `imports` phase reaches the import and what it writes into its files. */
type ImportsSpec = {
  /** Opens the import's page (app-kit's `ImportPage`). */
  open: ScreenOpener;
  /** The kinds the program offers. Default: engine-kit's `transfer.import.kinds`. */
  kinds?: (page: QaPage) => Promise<ImportKindSpec[]>;
  /** 3.23: the kinds not to bring in, as the engine's window did (`qaScopes`). Default: none. */
  except?: string[];
  /**
   * Values by kind, then by field key, where the kind of the field does not say a right one: a
   * choice's label, the name of another record, a number with its own rule.
   */
  values?: Record<string, Record<string, string>>;
  /**
   * The field whose text finds a kind's record in its list, by kind, where the record has no text or
   * code of its own (a purchase term is found by its product's name); its value is in `values`.
   * Default: its first text it must have, else its first text or code.
   */
  names?: Record<string, string>;
  /** Where a kind's records are listed, by kind. Default: the menu item named like the kind. */
  lists?: Record<string, ScreenOpener>;
  /**
   * 3.17: the kinds whose records are never deleted (an expense, a payment), by kind: taken back they
   * stay in the list, closed by a reversal, with this status in their row ("Geri alındı"). The
   * amounts around the list must then be what they were before the import.
   */
  reversed?: Record<string, string>;
};

/** Selectors and limits of the menu and primary-button rules (TASARIM.md sections 2 and 8). */
type RuleSpec = {
  /** The main menu's items. */
  menuItems?: string;
  /** The mobile bottom bar's items (web at 390 px). */
  bottomBarItems?: string;
  /** The most bottom-bar items besides "Daha fazla". Default 4. */
  bottomBarMax?: number;
  /** A primary button. */
  primary?: string;
  /**
   * The content pane, whose painted ground nothing but the page's heading block and tab list
   * may stand on (TASARIM §6 "Her şey kartta"). Default `main, [role="main"]`.
   */
  content?: string;
  /**
   * The vertical rhythm between blocks: a CSS length the page resolves. Default
   * `var(--hd-space-4, 16px)`.
   */
  rhythm?: string;
  /**
   * A card's inner padding: a CSS `padding` the page resolves. Text, a control or a
   * frame closer to its card's border is `layout.card-padding`. Default
   * `var(--app-card-padding, var(--hd-space-5, 20px) var(--hd-space-6, 24px))`.
   */
  cardPadding?: string;
  /**
   * The largest heading inside a card, a CSS length (TASARIM §6: a card title is 18 px); a larger
   * one is `layout.card-heading`. Default `var(--hd-type-title-4-size, 1.125rem)`.
   */
  cardHeading?: string;
  /** The corner that makes a framed block a card. Default `var(--hd-radius-md, 14px)`. */
  cardRadius?: string;
  /**
   * A tab's panel in the page's list's place: its one list's "Yeni …" does not stand in the card
   * (`layout.panel-primary`). Default `.hd-list__panel` (app-kit's `ListPage` `panel`).
   */
  listPanel?: string;
  /**
   * Labels of a read-only value that names another record: its value must be a link.
   * Default Müşteri, Tedarikçi, Araç, Plaka, Cihaz, Belge, Fatura, İş emri, Sipariş, Tahsilat,
   * Usta, Personel.
   */
  references?: string[];
  /**
   * 3.22: every table column of numbers, money or phones says how its cells are edited, or why
   * not (`layout.closed-cells`, `undeclaredCells`). Default false; a program turns it on once its
   * engine's tables say it.
   */
  cells?: boolean;
  /**
   * Screens (a name, a route's name and its tabs and dialogs, or a pattern) where "Bakiye" and a
   * signed amount may stand: a till's cash balance (Kasa). Default none.
   */
  balanceExempt?: (string | RegExp)[];
  /**
   * 3.8: Back of a desktop program's screen (TASARIM §2): on every screen, walking the
   * history. Default `[data-qa-back]` (app-kit 6).
   */
  back?: string;
  /** 3.24: the button that opens the menu of a narrow window. Default ui's "Bölümleri aç". */
  menuOpener?: string;
  /** 3.8: a crumb trail, which carries no arrow. Default app-kit's and ui's crumbs. */
  crumb?: string;
  /** 3.11: the section list of Ayarlar. Default app-kit's. */
  settings?: string;
  /**
   * 3.4.2: the "discard changes?" question of a dirty form (ui's `FORM_DISCARD_TEST_ID`); closing
   * dialogs answers it by the button that drops what was typed (ui's
   * `FORM_DISCARD_CONFIRM_TEST_ID`), else by its primary button. Default `[data-testid="ui-form-discard"]`.
   */
  discardDialog?: string;
};

/** The every-button sentinel's settings. */
type ButtonSpec = {
  /** Controls to click. */
  selector?: string;
  /** Labels never clicked (quit, sign out). */
  skip?: (string | RegExp)[];
  /** Controls inside these are the shell's: clicked on the first screen only. */
  shell?: string;
  /** The most controls clicked per screen; more is a finding (`button.over-limit`). Default 200. */
  maxPerScreen?: number;
};

/** Screen-link discovery. */
type DiscoverSpec = {
  /** Visit same-origin links found on screens. Default true. */
  links?: boolean;
  /** Turn every main-menu item into a route. Default true when no routes are given. */
  menu?: boolean;
  /** The most discovered screens. Default 40. */
  max?: number;
};

/** The pixel comparison with a baseline folder of an earlier run's screenshots. */
type DiffSpec = {
  /** The baseline folder (same file names as `<out>/shots`). */
  baseline: string;
  /** Per-channel difference under which two pixels count as equal (0–255). Default 16. */
  tolerance?: number;
  /** The share of differing pixels that is a finding (0–1). Default 0.001. */
  maxRatio?: number;
};

/** The whole QA definition of a product. */
type QaDefinition = {
  /** See `AppSpec`. */
  app: AppSpec;
  /** The screens to tour. */
  routes?: RouteSpec[];
  /** The scripted tasks. */
  tasks?: TaskSpec[];
  /**
   * 3.4 (TASARIM §11 "Rehber turları"): how to open the list of guided tours (app-kit's Yardım,
   * `data-qa-tour`); every tour is then run to its end. Default none.
   */
  tours?: { open: ScreenOpener };
  /**
   * 3.15: the import from a file. Every kind the program offers is written from a CSV and from an
   * .xlsx file, found in its list and taken back.
   */
  imports?: ImportsSpec;
  /** Forbidden words; default the TASARIM.md section 9 list. */
  terms?: TermRule[];
  /** Words and phrases never reported as forbidden (e.g. "Kredi kartı"). */
  allow?: (string | RegExp)[];
  /** Value formats; default the TASARIM.md section 9 table. */
  formats?: FormatRule[];
  /** The sizes; default the TASARIM.md section 10 set of the surface. */
  viewports?: Viewport[];
  /** The themes. Default light and dark. */
  themes?: Theme[];
  /** 3.23: the tour's looks, a size with its theme, where not every pair of the two is wanted. */
  looks?: Look[];
  /** See `RuleSpec`. */
  rules?: RuleSpec;
  /** See `ButtonSpec`. */
  buttons?: ButtonSpec;
  /** See `DiscoverSpec`. */
  discover?: DiscoverSpec;
  /** See `DiffSpec`. */
  diff?: DiffSpec;
  /** Severity overrides by rule id (e.g. `{ "diff.pixels": "medium" }`). */
  severity?: Record<string, Severity>;
  /**
   * Where a navigating control should land, by its label, when the label is not the screen's
   * name (e.g. `{ "Anahtar gir": "Lisans" }`). Others must land on a screen named like them.
   */
  targets?: Record<string, string>;
  /**
   * Generic action names ("Aç", "Düzenle", "Git"…) that name no screen: such a control is only
   * held to change the screen's heading when it navigates. Default: the list in the README.
   */
  genericVerbs?: string[];
  /** The lowest severity that fails the run. Default "low": every finding fails. */
  failOn?: Severity;
  /** 3.23: the engine tested, `engineOf(…)`: without it `keepScreenList` does not read the report. */
  engine?: EngineRef;
  /** 3.23: from `qaScopes`: the engine's screens tested here, as its own window did not. */
  testedHere?: string[];
};

/** A window size in a theme. */
type Look = { viewport: Viewport; theme: Theme };

/** A definition with every default filled in. */
type QaConfig = {
  app: Required<Pick<AppSpec, "setTheme" | "setViewport">> & AppSpec;
  routes: RouteSpec[];
  tasks: TaskSpec[];
  tours: { open: ScreenOpener } | null;
  imports: ImportsSpec | null;
  terms: TermRule[];
  allow: (string | RegExp)[];
  formats: FormatRule[];
  viewports: Viewport[];
  themes: Theme[];
  looks: Look[];
  rules: Required<RuleSpec>;
  buttons: Required<ButtonSpec>;
  discover: Required<DiscoverSpec>;
  diff: Required<DiffSpec> | null;
  severity: Record<string, Severity>;
  targets: Record<string, string>;
  genericVerbs: string[];
  failOn: Severity;
  engine?: EngineRef;
  testedHere: string[];
};

/** A checks subset to run. */
type CheckGroup =
  "tour" | "buttons" | "tasks" | "tours" | "imports" | "typing" | "lists";

/** One screenshot of the tour. */
type Shot = {
  /** "1280x800". */
  viewport: string;
  /** The theme. */
  theme: Theme;
  /** The file, relative to the output folder. */
  file: string;
  /** The diff image against the baseline, relative to the output folder, when it differs. */
  diff?: string;
};

/** A toured screen. */
type ScreenRecord = {
  /** The screen's name. */
  name: string;
  /** Its screenshots. */
  shots: Shot[];
};

/** A task's measured run. */
type TaskRecord = {
  /** The task's name. */
  name: string;
  /** Clicks the task took. */
  clicks: number;
  /** Keystrokes the task took (typed characters count one each). */
  keys: number;
  /** The budget. */
  budget: { clicks: number; keys?: number };
  /** No finding for this task. */
  passed: boolean;
};

/** The single report of a run. */
type QaReport = {
  /** The product's name. */
  product: string;
  /** ISO time the run started. */
  startedAt: string;
  /** ISO time the run ended. */
  finishedAt: string;
  /** Findings per severity, and the total. */
  summary: Record<Severity, number> & { total: number };
  /** 3.23: the phases the run had. */
  checks: CheckGroup[];
  /** 3.23: every declared screen, tab and dialog, by its name ("Müşteri › Ekler"). */
  declared: string[];
  /** 3.23: the import kinds tried, from both files. */
  imports: string[];
  /** 3.23: the engine and version tested, when the run says it (`engineOf`). */
  engine?: EngineRef;
  /** 3.23: the engine's screens tested here in full, as its own window did not (`qaScopes`). An earlier
   * version's report has none.
   */
  testedHere?: string[];
  /** The toured screens. */
  screens: ScreenRecord[];
  /** The tasks. */
  tasks: TaskRecord[];
  /** Every finding, most severe first. */
  findings: Finding[];
  /**
   * 3.24: what the rules on trial found: new rules, counted in the real programs before they judge
   * anything. Neither in `summary` nor in `exitCode`. An earlier version's report has none.
   */
  trial?: Finding[];
  /** The severity that fails the run. */
  failOn: Severity;
  /** 1 when a finding at or above `failOn` exists, else 0: pass it to `process.exit`. */
  exitCode: 0 | 1;
};

export type {
  AppSpec,
  ButtonSpec,
  CheckGroup,
  CheckId,
  CutList,
  DialogSpec,
  DiffSpec,
  DiscoverSpec,
  Finding,
  FormatRule,
  ImportFieldSpec,
  ImportKindSpec,
  ImportsSpec,
  Look,
  Place,
  QaConfig,
  QaConsoleMessage,
  QaDialog,
  QaDefinition,
  QaLocator,
  QaPage,
  QaReport,
  RouteSpec,
  RuleSpec,
  ScreenMatch,
  ScreenOpener,
  ScreenRecord,
  Severity,
  Shot,
  TaskRecord,
  TaskSpec,
  TermRule,
  Theme,
  ThemeSetter,
  Viewport,
  ViewportSetter,
};
