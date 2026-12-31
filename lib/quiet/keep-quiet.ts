/** A window as far as the quiet start touches it. */
type QuietWindow = {
  showInactive: () => void;
  isDestroyed: () => boolean;
  isVisible: () => boolean;
  isFocusable: () => boolean;
  setFocusable: (isFocusable: boolean) => void;
  setIgnoreMouseEvents: (isIgnored: boolean) => void;
  setOpacity: (opacity: number) => void;
  readonly webContents: {
    setBackgroundThrottling: (isAllowed: boolean) => void;
  };
};

/** The parts of Electron's main module the quiet start replaces. */
type QuietElectron = {
  readonly app: {
    focus: (options?: unknown) => void;
    show?: () => void;
    setActivationPolicy?: (policy: "accessory") => void;
    readonly commandLine: { appendSwitch: (name: string) => void };
    on: (
      event: "browser-window-created",
      listener: (event: unknown, window: QuietWindow) => void
    ) => unknown;
  };
  readonly BrowserWindow: {
    getFocusedWindow: () => QuietWindow | null;
    readonly prototype: Pick<QuietWindow, "isFocusable" | "setFocusable">;
  };
  readonly dialog: { showErrorBox: (title: string, content: string) => void };
};

/**
 * 3.20.3: a program under test leaves the computer to the person who works on it. Its windows open
 * without the focus and unseen (3.25.1: fully transparent, or each would open over the person's own
 * window), take neither a key nor a click of the person, and draw on while another program covers them; Playwright's own keys and clicks reach the page past all of it. What the
 * program asks of its windows is answered as if they had the focus. An error box of the system
 * (3.28.2) is no window of the program's: it is written to the log instead, or a program that cannot
 * start would open one over the person's work with every test.
 */
const keepQuiet = ({ app, BrowserWindow, dialog }: QuietElectron): void => {
  let front: QuietWindow | null = null;
  // Whether the program lets a window have the focus: a customer's monitor never does.
  const isOpenToFocus = new WeakMap<QuietWindow, boolean>();
  const bringForward = (window: QuietWindow): void => {
    if (isOpenToFocus.get(window) === true) front = window;
  };
  const { isFocusable, setFocusable } = BrowserWindow.prototype;
  const focused = (): QuietWindow | null =>
    front !== null && !front.isDestroyed() && front.isVisible() ? front : null;

  // Neither in the Dock nor able to come forward by itself (macOS only).
  app.setActivationPolicy?.("accessory");
  app.focus = () => undefined;
  if (app.show !== undefined) app.show = () => undefined;

  Object.assign(BrowserWindow.prototype, {
    show(this: QuietWindow) {
      bringForward(this);
      this.showInactive();
    },
    focus(this: QuietWindow) {
      bringForward(this);
    },
    isFocused(this: QuietWindow) {
      return focused() === this;
    },
    isFocusable(this: QuietWindow) {
      return isOpenToFocus.get(this) === true;
    },
    setFocusable(this: QuietWindow, isOpen: boolean) {
      isOpenToFocus.set(this, isOpen);
    },
  });
  BrowserWindow.getFocusedWindow = focused;
  dialog.showErrorBox = (title, content) =>
    void process.stderr.write(`error box: ${title}: ${content}\n`);

  app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
  app.commandLine.appendSwitch("disable-renderer-backgrounding");
  app.on("browser-window-created", (_event, window) => {
    isOpenToFocus.set(window, isFocusable.call(window));
    setFocusable.call(window, false);
    window.setIgnoreMouseEvents(true);
    window.setOpacity(0);
    window.webContents.setBackgroundThrottling(false);
  });
};

export { keepQuiet };
export type { QuietElectron, QuietWindow };
