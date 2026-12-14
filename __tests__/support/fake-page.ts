// A scripted stand-in for a Playwright page: screens with fixed inspections, controls whose
// click does one scripted thing, and the events and bindings the runner listens to.
import { writeFileSync } from "node:fs";

import { encodePng } from "../../lib/helpers/png.helper";
import countInput from "../../lib/probes/count-input";
import inspectPage from "../../lib/probes/inspect-page";
import type { PageInspection } from "../../lib/probes/inspect-page";
import settlePage from "../../lib/probes/settle-page";
import watchMutations from "../../lib/probes/watch-mutations";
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
  tabs?: Record<string, string>;
};

type Listener = (payload: unknown) => void;

const TINY = encodePng({
  width: 2,
  height: 1,
  data: new Uint8Array(8).fill(200),
});

class FakePage {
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
  readonly pressed: string[] = [];
  readonly clicked: string[] = [];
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
    const labels = Object.keys(screen.controls ?? {});
    const shell = new Set([...(screen.shell ?? []), ...this.menu]);
    const texts = (this.added.get(this.current) ?? []).map((text) => ({
      text,
      where: "p",
      inShell: false,
    }));
    return {
      url: screen.url,
      heading: screen.heading ?? this.current,
      layout: [],
      texts,
      menu: this.menu.map((label, index) => ({ label, index })),
      bottomBar: [],
      tabs: Object.keys(screen.tabs ?? {}).map((label, index) => ({
        label,
        index,
      })),
      primaries: [],
      controls: labels.map((label) => ({
        key: `button|${label}|0`,
        label,
        inShell: shell.has(label),
      })),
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
    if ((fn as unknown) === inspectPage) return this.inspection() as R;
    if ((fn as unknown) === settlePage) return true as R;
    if ((fn as unknown) === countInput) return undefined as R;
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

  keyboard = {
    press: async (key: string): Promise<void> => {
      this.pressed.push(key);
      const back = this.screen().escapeTo;
      if (key === "Escape" && back !== undefined) this.current = back;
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

  locator = (selector: string): QaLocator => ({
    hover: async () => {
      this.guard();
      if (this.hoverFails) throw new Error("hover timeout");
    },
    click: async () => {
      this.guard();
      this.click(selector);
    },
  });

  /** Simulates the user's input reaching the counter binding. */
  input(kind: "click" | "key", amount: number): void {
    (
      this.bindings.get("__hdQaInput") as (kind: string, amount: number) => void
    )(kind, amount);
  }

  private click(selector: string): void {
    const match = /^\[data-qa-(menu|tab|control)="(\d+)"\]$/.exec(selector);
    if (match === null) throw new Error(`unknown selector ${selector}`);
    const [, kind, raw] = match;
    const index = Number(raw);
    const inspection = this.inspection();
    if (kind === "menu") {
      const label = inspection.menu[index]?.label as string;
      this.clicked.push(label);
      const target = Object.keys(this.screens).find((key) => key === label);
      if (target === undefined) throw new Error(`no screen ${label}`);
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

export type { Action, FakeScreen };
export { asPage, FakePage, TINY };
