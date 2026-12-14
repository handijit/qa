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
});
