import { describe, expect, test, vi } from "vitest";

import electronHooks from "../lib/modules/electron-hooks";
import type {
  ElectronMain,
  QaElectronApp,
} from "../lib/modules/electron-hooks";
import type { QaPage } from "../lib/types";

const fakeElectron = () => {
  const maximized = {
    isMaximized: () => true,
    unmaximize: vi.fn(),
    setContentSize: vi.fn(),
  };
  const normal = {
    isMaximized: () => false,
    unmaximize: vi.fn(),
    setContentSize: vi.fn(),
  };
  const electron: ElectronMain = {
    BrowserWindow: { getAllWindows: () => [maximized, normal] },
    nativeTheme: { themeSource: "system" },
    dialog: {},
  };
  const app: QaElectronApp = {
    evaluate: async (fn, arg) => fn(electron, arg),
  };
  return { app, electron, maximized, normal };
};

describe("electronHooks", () => {
  test("should resize every window's content area, unmaximising first", async () => {
    const { app, maximized, normal } = fakeElectron();
    const setViewportSize = vi.fn(async () => undefined);
    await electronHooks(app).setViewport(
      { setViewportSize } as unknown as QaPage,
      {
        width: 1280,
        height: 800,
      }
    );
    expect(setViewportSize).toHaveBeenCalledWith({ width: 1280, height: 800 });
    expect(maximized.unmaximize).toHaveBeenCalledTimes(1);
    expect(normal.unmaximize).not.toHaveBeenCalled();
    expect(maximized.setContentSize).toHaveBeenCalledWith(1280, 800);
    expect(normal.setContentSize).toHaveBeenCalledWith(1280, 800);
  });

  test("should set the native theme source and the page's colour scheme", async () => {
    const { app, electron } = fakeElectron();
    const emulateMedia = vi.fn(async () => undefined);
    await electronHooks(app).setTheme(
      { emulateMedia } as unknown as QaPage,
      "dark"
    );
    expect(electron.nativeTheme.themeSource).toBe("dark");
    expect(emulateMedia).toHaveBeenCalledWith({ colorScheme: "dark" });
  });

  // 3.3.2: "Excel'e aktar" opens main's save dialog; its effect is counted, the box answered.
  test("should count main's native dialogs, answer them as cancelled, and wrap them once", async () => {
    const { app, electron } = fakeElectron();
    const page = {} as QaPage;
    const hooks = electronHooks(app);
    try {
      expect(await hooks.nativeEffects(page)).toBe(0);
      const dialog = electron.dialog as Record<
        string,
        (...args: unknown[]) => unknown
      >;
      const save = dialog.showSaveDialog;
      expect(await save?.({})).toEqual({ canceled: true, filePath: "" });
      expect(await dialog.showOpenDialog?.({})).toEqual({
        canceled: true,
        filePaths: [],
      });
      expect(await dialog.showMessageBox?.({})).toEqual({
        response: 0,
        checkboxChecked: false,
      });
      expect(dialog.showMessageBoxSync?.({})).toBe(0);
      expect(dialog.showSaveDialogSync?.({})).toBeUndefined();
      expect(await hooks.nativeEffects(page)).toBe(5);
      expect(dialog.showSaveDialog).toBe(save);
    } finally {
      delete (globalThis as { __hdQaNative?: number }).__hdQaNative;
    }
  });

  // 3.15: the import's file dialog is answered with the template, once.
  test("should answer the next open dialog with the picked file, and cancel the one after", async () => {
    const { app, electron } = fakeElectron();
    const page = {} as QaPage;
    const hooks = electronHooks(app);
    try {
      await hooks.pickFile(page, "/tmp/kayit.csv");
      const dialog = electron.dialog as Record<string, () => unknown>;
      expect(await dialog.showSaveDialog?.()).toEqual({
        canceled: true,
        filePath: "",
      });
      expect(await dialog.showOpenDialog?.()).toEqual({
        canceled: false,
        filePaths: ["/tmp/kayit.csv"],
      });
      expect(await dialog.showOpenDialog?.()).toEqual({
        canceled: true,
        filePaths: [],
      });
    } finally {
      delete (globalThis as { __hdQaNative?: number }).__hdQaNative;
    }
  });
});
