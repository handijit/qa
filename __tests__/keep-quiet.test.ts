import { describe, expect, test, vi } from "vitest";

import { QA_LAUNCH_ARGS } from "../lib/index";
import { keepQuiet } from "../lib/quiet/keep-quiet";
import type { QuietElectron, QuietWindow } from "../lib/quiet/keep-quiet";

/** Electron's main module as far as the quiet start reaches, with everything it would take. */
const electron = (isMac = true) => {
  const taken = vi.fn();
  const switches: string[] = [];
  let created: (event: unknown, window: QuietWindow) => void = () => undefined;
  class BrowserWindow {
    static getFocusedWindow = (): QuietWindow | null => null;
    isShown = false;
    isGone = false;
    /** The system's own answer: whether a person can give the window the focus. */
    isOpenToPerson = true;
    readonly setIgnoreMouseEvents = vi.fn();
    readonly setOpacity = vi.fn();
    readonly webContents = { setBackgroundThrottling: vi.fn() };
    show(): void {
      taken("show");
    }
    focus(): void {
      taken("focus");
    }
    isFocused(): boolean {
      return false;
    }
    isFocusable(): boolean {
      return this.isOpenToPerson;
    }
    setFocusable(isFocusable: boolean): void {
      this.isOpenToPerson = isFocusable;
    }
    showInactive(): void {
      this.isShown = true;
    }
    isDestroyed(): boolean {
      return this.isGone;
    }
    isVisible(): boolean {
      return this.isShown;
    }
  }
  const policy = vi.fn();
  const app: QuietElectron["app"] = {
    focus: () => taken("app.focus"),
    ...(isMac && {
      show: () => taken("app.show"),
      setActivationPolicy: policy,
    }),
    commandLine: { appendSwitch: (name) => void switches.push(name) },
    on: (_event, listener) => (created = listener),
  };
  const dialog = { showErrorBox: (): void => taken("error box") };
  keepQuiet({ app, BrowserWindow, dialog });
  const open = (): BrowserWindow => {
    const window = new BrowserWindow();
    created(null, window);
    return window;
  };
  return { app, BrowserWindow, dialog, open, policy, switches, taken };
};

describe("the quiet start of a program under test (3.20.3)", () => {
  test("should show its windows without taking the focus, the keyboard or the mouse", () => {
    const { app, open, policy, switches, taken } = electron();
    const window = open();
    window.show();
    window.focus();
    app.focus({ steal: true });
    app.show?.();
    expect(taken).not.toHaveBeenCalled();
    expect(window.isShown).toBe(true);
    expect(policy).toHaveBeenCalledWith("accessory");
    expect(window.isOpenToPerson).toBe(false);
    expect(window.setIgnoreMouseEvents).toHaveBeenCalledWith(true);
    // Shown without the focus it would still open over the person's own window.
    expect(window.setOpacity).toHaveBeenCalledWith(0);
    // Covered by the person's own window it is drawn on: a test must not wait for it.
    expect(window.webContents.setBackgroundThrottling).toHaveBeenCalledWith(
      false
    );
    expect(switches).toContain("disable-backgrounding-occluded-windows");
  });

  test("should answer the program as if the window it brought forward had the focus", () => {
    const { BrowserWindow, open } = electron();
    const [first, second] = [open(), open()];
    expect(BrowserWindow.getFocusedWindow()).toBeNull();
    first.show();
    second.show();
    expect(second.isFocused()).toBe(true);
    first.focus();
    expect([first.isFocused(), second.isFocused()]).toEqual([true, false]);
    expect(BrowserWindow.getFocusedWindow()).toBe(first);
    first.isShown = false;
    expect(BrowserWindow.getFocusedWindow()).toBeNull();
    first.isShown = true;
    first.isGone = true;
    expect(first.isFocused()).toBe(false);
  });

  test("should keep a window the program closed to the focus, a customer's monitor, out of it", () => {
    const { BrowserWindow, open } = electron();
    const [own, monitor] = [open(), open()];
    monitor.setFocusable(false);
    own.show();
    monitor.show();
    expect([own.isFocusable(), monitor.isFocusable()]).toEqual([true, false]);
    expect(BrowserWindow.getFocusedWindow()).toBe(own);
    // Opened to the focus again, the program is told so and the person still cannot reach it.
    monitor.setFocusable(true);
    expect([monitor.isFocusable(), monitor.isOpenToPerson]).toEqual([
      true,
      false,
    ]);
  });

  // Guard: a program that could not start put its error box over the person's work with every test.
  test("should write an error box of the system to the log, never to the screen", () => {
    const { dialog, taken } = electron();
    const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    (dialog as QuietElectron["dialog"]).showErrorBox(
      "Program açılamadı",
      "Error: no icon"
    );
    expect(write).toHaveBeenCalledWith(
      "error box: Program açılamadı: Error: no icon\n"
    );
    expect(taken).not.toHaveBeenCalled();
    write.mockRestore();
  });

  test("should start where the system has no Dock", () => {
    const { app, open, taken } = electron(false);
    open().show();
    app.focus();
    expect(taken).not.toHaveBeenCalled();
    expect(app.show).toBeUndefined();
  });

  test("should take Electron from the program that loads it", async () => {
    const require = vi.fn(() => ({
      app: {
        focus: vi.fn(),
        commandLine: { appendSwitch: vi.fn() },
        on: vi.fn(),
      },
      BrowserWindow: class {},
      dialog: {},
    }));
    vi.doMock("node:module", () => ({ createRequire: () => require }));
    await import("../lib/quiet/index");
    expect(require).toHaveBeenCalledWith("electron");
    vi.doUnmock("node:module");
  });

  test("should be loaded by the launch arguments, before the program's folder", () => {
    expect(QA_LAUNCH_ARGS[0]).toBe("--lang=tr-TR");
    expect(QA_LAUNCH_ARGS[1]).toBe("-r");
    expect(QA_LAUNCH_ARGS[2]).toMatch(/quiet\.cjs$/);
    expect(QA_LAUNCH_ARGS).toHaveLength(3);
  });
});
