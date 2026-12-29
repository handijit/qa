// A scripted stand-in for a Playwright page: screens with fixed inspections, controls whose
// click does one scripted thing, and the events and bindings the runner listens to.
import { writeFileSync } from "node:fs";

import { encodePng } from "../../lib/helpers/png.helper";
import countInput from "../../lib/probes/count-input";
import inspectFields from "../../lib/probes/inspect-fields";
import type { FieldsInspection } from "../../lib/probes/inspect-fields";
import inspectForm from "../../lib/probes/inspect-form";
import type { FormProbe, FormReading } from "../../lib/probes/inspect-form";
import inspectLook from "../../lib/probes/inspect-look";
import type { LookIssue } from "../../lib/probes/inspect-look";
import inspectMenus from "../../lib/probes/inspect-menus";
import inspectNav from "../../lib/probes/inspect-nav";
import type { NavInspection } from "../../lib/probes/inspect-nav";
import inspectOrder from "../../lib/probes/inspect-order";
import undeclaredCells from "../../lib/probes/undeclared-cells";
import unsaidCells from "../../lib/probes/unsaid-cells";
import inspectOverlap from "../../lib/probes/inspect-overlap";
import type { OverlapIssue } from "../../lib/probes/inspect-overlap";
import inspectTours from "../../lib/probes/inspect-tours";
import isShown from "../../lib/probes/is-shown";
import type {
  TourBlocked,
  TourEntry,
  TourMotionState,
  TourState,
} from "../../lib/probes/inspect-tours";
import type { OrderInspection } from "../../lib/probes/inspect-order";
import inspectPage from "../../lib/probes/inspect-page";
import type { PageInspection } from "../../lib/probes/inspect-page";
import settlePage from "../../lib/probes/settle-page";
import watchMutations from "../../lib/probes/watch-mutations";
import leftDialogs from "../../lib/probes/left-dialogs";
import type { LeftDialog } from "../../lib/probes/left-dialogs";
import watchTabs from "../../lib/probes/watch-tabs";
import type { TabsIssue, TabsWatch } from "../../lib/probes/watch-tabs";
import type { QaLocator, QaPage, Viewport } from "../../lib/types";

/** What a click on a control does. */
type Action =
  | { go: string }
  | "mutate"
  | "none"
  | "throw"
  | "fail-click"
  | "close"
  | "popup"
  | { text: string }
  | { error: string }
  | { console: string };

type FakeScreen = {
  url: string;
  heading?: string;
  /** Overrides of the inspection. */
  inspection?: Partial<PageInspection>;
  /** Control label → what its click does. */
  controls?: Record<string, Action>;
  /** Shell control labels (menu items are shell controls too). */
  shell?: string[];
  /** The screen Escape returns to (a dialog's page). */
  escapeTo?: string;
  /** Labels of the controls that start a guided tour. */
  tourCards?: string[];
  /** Labels of the controls that close a tab of the strip. */
  tabCloses?: string[];
  tabs?: Record<string, string>;
  /** What pressing the tabs one after another finds; "fail": the page is another by then. */
  tabMoves?: TabsIssue[] | "fail";
  /** Dialogs open in the tabs left behind; "fail": a tab loads another page. */
  leftDialogs?: LeftDialog[] | "fail";
  /** Where the search of the top bar stands. */
  search?: TabsWatch["search"];
  /** Toggles by label: their state persists, as a saved setting does. */
  toggles?: Record<string, FakeToggle>;
  /**
   * Controls the screen draws anew between the sentinel's reading and its click, by label: how
   * many times the tagged node goes away (its click times out, nothing matches the tag).
   */
  redraw?: Record<string, number>;
  /**
   * Controls whose tagged node the screen hides and draws again elsewhere while it settles (a
   * list still loading under load), by label: how many times. The old node stays in the
   * document, hidden: its click times out while the tag still matches (3.6).
   */
  hideOnSettle?: Record<string, number>;
  /** Controls the screen drops for good while it settles (a row that left the list). */
  vanishOnSettle?: string[];
  /** Readings before the screen's tabs are drawn (its data arrives late). */
  tabsLate?: number;
  /** Controls that vanish for good once redrawn (the next reading does not list them). */
  vanishOnRedraw?: string[];
  /** Controls that stand in a notice. */
  notices?: string[];
  /**
   * A dirty form's discard question is open: Escape keeps it, its confirm goes to `escapeTo`. With
   * "or-save" its main button saves instead (ui 4.30).
   */
  asksDiscard?: boolean | "or-save";
  /** Guided tours this screen lists (3.4): each one's steps and the missing ones per step. */
  tours?: Record<string, FakeTour>;
  /** The left menu's items as the tour check reads them (3.21). */
  menuItems?: string[];
  /** The overlap probe's reading (default: nothing). */
  overlaps?: OverlapIssue[];
  /** The look probe's reading (default: nothing). */
  looks?: LookIssue[];
  /** The columns the cell probe names (default: none). */
  cells?: string[];
  /** The columns the unsaid cell probe names (default: none). */
  unsaid?: string[];
  /** The order probe's reading (default: nothing, no edges). */
  order?: OrderInspection;
  /** The first readings of the order probe, taken with the computer's cursor over the page. */
  pointedOrders?: OrderInspection[];
  /** Menu buttons: each one's items; `print` a visible print button; `fail` a trigger that will not open. */
  menus?: { items: string[][]; print?: boolean; fail?: number };
  /** 3.8: the navigation probe's reading (default: Back on screen, no arrow, no dialog). */
  nav?: Partial<NavInspection>;
  /** 3.9: the fields probe's reading (default: Turkish, no date field, nothing ungrouped). */
  fields?: Partial<FieldsInspection>;
  /** 3.8: where Back goes (default the screen before, the history); "fail" cannot be clicked. */
  back?: string;
  /**
   * 3.8: the dialog's first one-line field and what Enter in it does: `mutate` changes the page,
   * `go` opens another screen; `reading` is the form probe's reading after it.
   */
  form?: {
    field: string | null;
    enter?: { mutate?: boolean; go?: string };
    reading?: Partial<FormReading>;
  };
};

type FakeToggle = {
  state: "true" | "false";
  /** A radio's group. */
  group?: string;
  /** Changes once, then never back. */
  oneWay?: boolean;
  /** Goes away once clicked. */
  vanish?: boolean;
  /** The click that would put it back fails. */
  failBack?: boolean;
  /** Pressing it opens another screen. */
  go?: string;
  clicks?: number;
};

/** A guided tour as the fake runs it: its title and, per step, the step's id and its missing. */
type FakeTour = {
  title: string;
  steps: {
    id: string;
    missing?: string[];
    motion?: TourMotionState;
    blocked?: TourBlocked;
    menuItem?: string;
    /** Its target can be pressed after so many readings (the page was still scrolling). */
    standsAfter?: number;
  }[];
  /** Its button cannot be clicked. */
  isBroken?: boolean;
  /** It never ends. */
  isEndless?: boolean;
  /**
   * Its last step has no target: after the forward button the card before it stands for so many
   * readings, then says the step is missing (ui waits for the step's screen first).
   */
  lastMissing?: { id: string; readings: number };
};

type Listener = (payload: unknown) => void;

const TINY = encodePng({
  width: 2,
  height: 1,
  data: new Uint8Array(8).fill(200),
});

class FakePage {
  /** How often each step was read. */
  private readonly stepReads = new Map<string, number>();
  current: string;
  closed = false;
  hoverFails = false;
  mutations = 0;
  readonly listeners = new Map<string, Listener[]>();
  readonly bindings = new Map<string, (...args: never[]) => unknown>();
  readonly initScripts: string[] = [];
  readonly sizes: Viewport[] = [];
  readonly schemes: string[] = [];
  readonly shots: string[] = [];
  /** Where the pointer is: over the control clicked or hovered last, or a point moved to. */
  pointer = "nowhere";
  /** Where the pointer was at each shot. */
  readonly pointerAtShots: string[] = [];
  readonly pressed: string[] = [];
  readonly clicked: string[] = [];
  /** The menu button opened last. */
  openMenu = -1;
  /** 3.8: the screen before the last menu click, where Back returns. */
  previous: string | null = null;
  /** 3.8: the screen whose dialog field the form probe marked. */
  formScreen = "";
  /** The tour running and its step. */
  tour: { id: string; step: number; waited?: number } | null = null;
  /** Extra texts added by clicks, per screen. */
  readonly added = new Map<string, string[]>();
  /** Runs for functions the fake does not know (the default theme setter). */
  other: (fn: unknown, arg: unknown) => unknown = () => undefined;

  constructor(
    readonly screens: Record<string, FakeScreen>,
    start: string,
    readonly menu: string[] = []
  ) {
    this.current = start;
  }

  private screen(): FakeScreen {
    return this.screens[this.current] as FakeScreen;
  }

  private guard(): void {
    if (this.closed)
      throw new Error("Target page, context or browser has been closed");
  }

  emit(event: string, payload: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) listener(payload);
  }

  inspection(): PageInspection {
    const screen = this.screen();
    // A redrawn control that vanished for good is not there.
    const labels = Object.keys(screen.controls ?? {}).filter(
      (label) =>
        !this.vanished.has(label) &&
        (!(screen.vanishOnRedraw ?? []).includes(label) ||
          (screen.redraw?.[label] ?? 0) > 0)
    );
    const shell = new Set([...(screen.shell ?? []), ...this.menu]);
    const texts = (this.added.get(this.current) ?? []).map((text) => ({
      text,
      where: "p",
      inShell: false,
    }));
    return {
      url: screen.url,
      heading: screen.heading ?? this.current,
      activeNav: "",
      marked: [],
      layout: [],
      texts,
      menu: this.menu.map((label, index) => ({ label, index })),
      bottomBar: [],
      tabs: Object.keys(screen.tabs ?? {}).map((label, index) => ({
        label,
        index,
      })),
      primaries: [],
      controls: [
        ...labels.map((label) => ({
          key: `button|${label}|0`,
          label,
          inShell: shell.has(label),
          ...((screen.notices ?? []).includes(label) ? { inNotice: true } : {}),
          ...((screen.tourCards ?? []).includes(label)
            ? { startsTour: true }
            : {}),
          ...((screen.tabCloses ?? []).includes(label)
            ? { closesTab: true }
            : {}),
        })),
        ...Object.entries(screen.toggles ?? {})
          .filter(
            ([, toggle]) =>
              !(toggle.vanish === true && (toggle.clicks ?? 0) > 0)
          )
          .map(([label, toggle]) => {
            const chosen = Object.entries(screen.toggles ?? {}).find(
              ([, other]) =>
                toggle.group !== undefined &&
                other.group === toggle.group &&
                other.state === "true"
            );
            return {
              key: `switch|${label}|0`,
              label,
              inShell: false,
              state: toggle.state,
              ...(toggle.group !== undefined &&
              (toggle.state === "true" || chosen === undefined)
                ? { passive: true }
                : {}),
              ...(toggle.group !== undefined &&
              toggle.state === "false" &&
              chosen !== undefined
                ? { restoreKey: `switch|${chosen[0]}|0` }
                : {}),
            };
          }),
      ],
      links: [],
      hasDialog: screen.escapeTo !== undefined,
      ...screen.inspection,
    };
  }

  // --- QaPage ---
  url = (): string => this.screen().url;

  goto = async (url: string): Promise<null> => {
    this.guard();
    const name = Object.keys(this.screens).find(
      (key) => this.screens[key]?.url === url
    );
    if (name === undefined)
      throw new Error(`net::ERR_FILE_NOT_FOUND at ${url}`);
    this.current = name;
    return null;
  };

  evaluate = async <R, A>(
    fn: (arg: A) => R | Promise<R>,
    arg: A
  ): Promise<R> => {
    this.guard();
    if ((fn as unknown) === inspectPage) {
      // A reading tags the controls afresh.
      this.gone.clear();
      this.hidden.clear();
      const screen = this.screen();
      if ((screen.tabsLate ?? 0) > 0) {
        screen.tabsLate = (screen.tabsLate as number) - 1;
        return { ...this.inspection(), tabs: [] } as R;
      }
      const inspection = this.inspection();
      this.tagged = inspection.controls.map(({ label }) => label);
      this.taggedTabs = inspection.tabs.map(({ label }) => label);
      return inspection as R;
    }
    if ((fn as unknown) === settlePage) {
      // The screen redraws while it settles: the tags taken before go stale.
      if (
        this.hovered !== undefined &&
        (this.screen().vanishOnSettle ?? []).includes(this.hovered)
      )
        this.vanished.add(this.hovered);
      for (const [label, left] of Object.entries(
        this.screen().hideOnSettle ?? {}
      )) {
        if (left > 0 && this.tagged.includes(label)) this.hidden.add(label);
      }
      return true as R;
    }
    if ((fn as unknown) === isShown) {
      const label = this.labelAt(String(arg));
      if (label !== undefined)
        return (!this.gone.has(label) && !this.hidden.has(label)) as R;
      const asks = this.screen().asksDiscard ?? false;
      return (
        String(arg).includes("discard-confirm")
          ? asks === "or-save"
          : asks !== false
      ) as R;
    }
    if ((fn as unknown) === inspectTours) {
      const tours = this.screen().tours ?? {};
      if (arg === "list")
        return Object.entries(tours).map(([id, tour]): TourEntry => ({
          id,
          title: tour.title,
        })) as R;
      if (arg === "menu") return (this.screen().menuItems ?? []) as R;
      if (this.tour === null) return null as R;
      const steps = (tours[this.tour.id] as FakeTour).steps;
      const step = steps[Math.min(this.tour.step, steps.length - 1)];
      const late = (tours[this.tour.id] as FakeTour).lastMissing;
      if (this.tour.waited !== undefined) this.tour.waited += 1;
      const isSaid =
        late !== undefined && (this.tour.waited ?? 0) > late.readings;
      return {
        step: step?.id ?? "",
        missing: [
          ...steps
            .slice(0, this.tour.step + 1)
            .flatMap((each) => each.missing ?? []),
          ...(isSaid ? [late.id] : []),
        ],
        blocked: this.isStanding(step) ? null : (step?.blocked ?? null),
        motion: step?.motion ?? null,
        menuItem: step?.menuItem ?? null,
      } satisfies TourState as R;
    }
    if ((fn as unknown) === inspectOrder)
      return (this.screen().pointedOrders?.shift() ??
        this.screen().order ?? { issues: [], edges: null }) as R;
    if ((fn as unknown) === inspectOverlap)
      return (this.screen().overlaps ?? []) as R;
    if ((fn as unknown) === inspectLook)
      return (this.screen().looks ?? []) as R;
    if ((fn as unknown) === undeclaredCells)
      return (this.screen().cells ?? []) as R;
    if ((fn as unknown) === unsaidCells)
      return (this.screen().unsaid ?? []) as R;
    if ((fn as unknown) === inspectMenus) {
      const menus = this.screen().menus;
      if (arg === "items") return (menus?.items[this.openMenu] ?? []) as R;
      return {
        count: menus?.items.length ?? 0,
        hasVisiblePrint: menus?.print ?? false,
      } as R;
    }
    if ((fn as unknown) === leftDialogs) {
      const left = this.screen().leftDialogs ?? [];
      if (left === "fail") throw new Error("Execution context was destroyed");
      return left as R;
    }
    if ((fn as unknown) === watchTabs) {
      const { tabMoves = [], search = null } = this.screen();
      if (tabMoves === "fail") throw new Error("Execution context destroyed");
      return {
        issues: (arg as { from: number }).from === 0 ? tabMoves : [],
        search,
      } as R;
    }
    if ((fn as unknown) === countInput) return undefined as R;
    if ((fn as unknown) === inspectFields)
      return {
        language: "tr-TR",
        dateFields: 0,
        ungrouped: [],
        ...this.screen().fields,
      } satisfies FieldsInspection as R;
    if ((fn as unknown) === inspectNav)
      return {
        back: { disabled: false },
        crumbArrow: null,
        unknownSections: [],
        hasDialog: false,
        ...this.screen().nav,
      } satisfies NavInspection as R;
    if ((fn as unknown) === inspectForm) {
      // The reading is the marked dialog's, also after Enter moved to another screen.
      if ((arg as FormProbe).action === "mark") this.formScreen = this.current;
      const form = this.screens[this.formScreen]?.form;
      if ((arg as FormProbe).action === "mark")
        return {
          field: form?.field ?? null,
          isOpen: false,
          hasInvalid: false,
          isFocusOnFirstInvalid: false,
        } satisfies FormReading as R;
      return {
        field: null,
        isOpen: true,
        hasInvalid: false,
        isFocusOnFirstInvalid: false,
        ...form?.reading,
      } satisfies FormReading as R;
    }
    if ((fn as unknown) === watchMutations) {
      if (arg === "arm") {
        this.mutations = 0;
        return 0 as R;
      }
      return this.mutations as R;
    }
    return this.other(fn, arg) as R;
  };

  screenshot = async ({ path }: { path: string }): Promise<Buffer> => {
    this.guard();
    writeFileSync(path, TINY);
    this.shots.push(path);
    this.pointerAtShots.push(this.pointer);
    return Buffer.from(TINY);
  };

  setViewportSize = async (size: Viewport): Promise<void> => {
    this.sizes.push(size);
  };

  emulateMedia = async ({
    colorScheme,
  }: {
    colorScheme: string;
  }): Promise<void> => {
    this.schemes.push(colorScheme);
  };

  mouse = {
    move: async (x: number, y: number): Promise<void> => {
      this.pointer = `${String(x)},${String(y)}`;
    },
  };

  keyboard = {
    press: async (key: string): Promise<void> => {
      this.pressed.push(key);
      const enter = this.screen().form?.enter;
      if (key === "Enter" && enter !== undefined) {
        if (enter.mutate === true) this.mutations += 1;
        if (enter.go !== undefined) this.current = enter.go;
      }
      const back = this.screen().escapeTo;
      if (key === "Escape") this.openMenu = -1;
      if (key === "Escape") this.tour = null;
      if (
        key === "Escape" &&
        back !== undefined &&
        (this.screen().asksDiscard ?? false) === false
      )
        this.current = back;
    },
  };

  exposeFunction = async (
    name: string,
    fn: (...args: never[]) => unknown
  ): Promise<void> => {
    this.bindings.set(name, fn);
  };

  addInitScript = async ({ content }: { content: string }): Promise<void> => {
    this.initScripts.push(content);
  };

  on = (event: string, listener: Listener): this => {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
    return this;
  };

  /** Notices an earlier screen left standing. */
  leftNotices = 0;
  /** The first of them goes by itself while it is pressed. */
  noticeRunsOut = false;
  /** Labels whose tagged node went away (see `redraw`). */
  readonly gone = new Set<string>();
  /** The control the last hover was on. */
  hovered: string | undefined = undefined;
  /** Labels the screen dropped while it settled (see `vanishOnSettle`). */
  readonly vanished = new Set<string>();
  /** Labels whose tagged node is still there but hidden (see `hideOnSettle`). */
  readonly hidden = new Set<string>();
  /** The control labels as the last reading tagged them. */
  tagged: string[] = [];
  taggedTabs: string[] = [];

  locator = (selector: string): QaLocator => ({
    fill: async () => undefined,
    hover: async () => {
      this.guard();
      this.pointer = selector;
      this.hovered = this.labelAt(selector);
      if (this.hoverFails) throw new Error("hover timeout");
    },
    click: async () => {
      this.guard();
      this.pointer = selector;
      if (selector.includes("toast__close")) {
        this.leftNotices -= 1;
        if (this.noticeRunsOut) {
          this.noticeRunsOut = false;
          throw new Error("locator.click: Timeout 5000ms exceeded.");
        }
        this.clicked.push("notice");
        return;
      }
      if (selector.includes("ui-form-discard")) {
        const isSave =
          this.screen().asksDiscard === "or-save" &&
          !selector.includes("discard-confirm");
        this.clicked.push(isSave ? "save" : "discard");
        this.current = this.screen().escapeTo as string;
        return;
      }
      if (this.clickTour(selector)) return;
      if (selector === "[data-qa-enter]") return;
      if (selector.startsWith("[data-qa-back]")) {
        const to = this.screen().back ?? this.previous;
        if (to === "fail") throw new Error("Timeout 5000ms exceeded.");
        if (to !== null) this.current = to;
        return;
      }
      const label = this.labelAt(selector);
      const left =
        label === undefined ? 0 : (this.screen().redraw?.[label] ?? 0);
      if (label !== undefined && this.hidden.has(label)) {
        const hides = this.screen().hideOnSettle as Record<string, number>;
        hides[label] = (hides[label] as number) - 1;
        throw new Error(
          `locator.click: Timeout 5000ms exceeded.\nwaiting for ${selector}\n  - element is not visible`
        );
      }
      if (label !== undefined && left > 0) {
        (this.screen().redraw as Record<string, number>)[label] = left - 1;
        this.gone.add(label);
        throw new Error(
          `locator.click: Timeout 5000ms exceeded.\nwaiting for ${selector}`
        );
      }
      this.click(selector);
    },
    count: async () => {
      if (selector.includes("toast__close")) return this.leftNotices;
      const label = this.labelAt(selector);
      return label !== undefined && this.gone.has(label) ? 0 : 1;
    },
  });

  private isStanding(step: FakeTour["steps"][number] | undefined): boolean {
    if (step?.standsAfter === undefined) return false;
    const reads = (this.stepReads.get(step.id) ?? 0) + 1;
    this.stepReads.set(step.id, reads);
    return reads > step.standsAfter;
  }

  /** A guided tour's button or its forward button (3.4). */
  private clickTour(selector: string): boolean {
    const start = /^\[data-qa-tour="([^"]+)"\]$/.exec(selector);
    if (start !== null) {
      const tour = this.screen().tours?.[start[1] as string] as FakeTour;
      if (tour.isBroken === true) throw new Error("not visible");
      this.tour =
        tour.steps.length === 0 ? null : { id: start[1] as string, step: 0 };
      return true;
    }
    if (selector !== "[data-ui-tour] [data-tour-forward]") return false;
    const running = this.tour as { id: string; step: number; waited?: number };
    const tour = this.screen().tours?.[running.id] as FakeTour;
    if (
      tour.lastMissing !== undefined &&
      running.waited === undefined &&
      running.step === tour.steps.length - 1
    ) {
      running.waited = 0;
      return true;
    }
    if (tour.isEndless === true) return true;
    running.step += 1;
    if (running.step >= tour.steps.length) this.tour = null;
    return true;
  }

  /** The label of a control tag, if the selector is one. */
  private labelAt(selector: string): string | undefined {
    const match = /^\[data-qa-(control|tab)="(\d+)"\]$/.exec(selector);
    if (match === null) return undefined;
    return (match[1] === "tab" ? this.taggedTabs : this.tagged)[
      Number(match[2])
    ];
  }

  /** Simulates the user's input reaching the counter binding. */
  input(kind: "click" | "key", amount: number): void {
    (
      this.bindings.get("__hdQaInput") as (kind: string, amount: number) => void
    )(kind, amount);
  }

  private click(selector: string): void {
    const match = /^\[data-qa-(menu|tab|control|more)="(\d+)"\]$/.exec(
      selector
    );
    if (match === null) throw new Error(`unknown selector ${selector}`);
    const [, kind, raw] = match;
    const index = Number(raw);
    if (kind === "more") {
      if (this.screen().menus?.fail === index) throw new Error("not visible");
      this.openMenu = index;
      return;
    }
    const inspection = this.inspection();
    if (kind === "menu") {
      const label = inspection.menu[index]?.label as string;
      this.clicked.push(label);
      const target = Object.keys(this.screens).find((key) => key === label);
      if (target === undefined) throw new Error(`no screen ${label}`);
      this.previous = this.current;
      this.current = target;
      return;
    }
    if (kind === "tab") {
      const label = inspection.tabs[index]?.label as string;
      this.clicked.push(label);
      this.current = this.screen().tabs?.[label] as string;
      return;
    }
    const label = inspection.controls[index]?.label as string;
    this.clicked.push(label);
    const toggle = this.screen().toggles?.[label];
    if (toggle !== undefined) {
      toggle.clicks = (toggle.clicks ?? 0) + 1;
      if (toggle.go !== undefined) {
        this.mutations += 1;
        this.current = toggle.go;
        return;
      }
      if (toggle.failBack === true && toggle.clicks > 1)
        throw new Error("detached");
      if (toggle.oneWay === true && toggle.clicks > 1) return;
      if (toggle.group === undefined) {
        toggle.state = toggle.state === "true" ? "false" : "true";
        return;
      }
      for (const other of Object.values(this.screen().toggles ?? {})) {
        if (other.group === toggle.group) other.state = "false";
      }
      toggle.state = "true";
      return;
    }
    const action = this.screen().controls?.[label] ?? "none";
    if (action === "mutate") this.mutations += 1;
    else if (action === "throw")
      throw new Error("Timeout 5000ms exceeded.\nCall log: …");
    else if (action === "fail-click")
      throw new Error("Element is outside of the viewport");
    else if (action === "close") this.closed = true;
    else if (action === "popup") this.emit("popup", {});
    else if (typeof action === "object" && "go" in action)
      this.current = action.go;
    else if (typeof action === "object" && "text" in action) {
      this.mutations += 1;
      this.added.set(this.current, [
        ...(this.added.get(this.current) ?? []),
        action.text,
      ]);
    } else if (typeof action === "object" && "error" in action) {
      this.mutations += 1;
      this.emit("pageerror", new Error(action.error));
    } else if (typeof action === "object" && "console" in action) {
      this.mutations += 1;
      this.emit("console", { type: () => "error", text: () => action.console });
      this.emit("console", { type: () => "warning", text: () => "ignored" });
    }
  }
}

/** The fake as the structural page type the runner takes. */
const asPage = (fake: FakePage): QaPage => fake as unknown as QaPage;

export type { Action, FakeScreen, FakeToggle };
export { asPage, FakePage, TINY };
