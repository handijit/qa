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

describe("electronHooks.limitLists", () => {
  type Handler = (event: unknown, call: unknown) => Promise<unknown>;
  const program = () => {
    vi.stubGlobal("__hdQaLists", undefined);
    const rows = [1, 2, 3, 4, 5];
    const invoke = vi.fn(async (_event: unknown, call: unknown) => {
      const { input = {} } = call as {
        input?: { limit?: number; cursor?: number };
      };
      const from = input.cursor ?? 0;
      return {
        ok: true,
        value: {
          rows: rows.slice(from, from + (input.limit ?? 100)),
          total: rows.length,
        },
      };
    });
    const handlers = new Map<string, Handler>([["program:invoke", invoke]]);
    const electron = {
      ...fakeElectron().electron,
      ipcMain: { _invokeHandlers: handlers },
    };
    const hooks = electronHooks({
      evaluate: async (fn, arg) => fn(electron, arg),
    });
    const limit = (rowsAtMost: number | null) =>
      hooks.limitLists({} as QaPage, rowsAtMost);
    const call = (channel: string, input?: unknown) =>
      (handlers.get("program:invoke") as Handler)(null, { channel, input });
    return { call, invoke, limit };
  };

  test("should shorten the lists and name the ones cut", async () => {
    const { call, invoke, limit } = program();
    expect(await limit(2)).toEqual([]);
    await call("party:list", { search: "a", limit: 100 });
    await call("product:list");
    await call("party:get", "p1");
    expect(invoke.mock.calls.map(([, sent]) => sent)).toEqual([
      { channel: "party:list", input: { search: "a", limit: 2 } },
      { channel: "product:list", input: { limit: 2 } },
      { channel: "party:get", input: "p1" },
    ]);
    expect(await limit(null)).toEqual([
      { channel: "party:list", shown: 2, total: 5 },
      { channel: "product:list", shown: 2, total: 5 },
    ]);
    await call("party:list", { limit: 100 });
    expect(invoke.mock.lastCall?.[1]).toEqual({
      channel: "party:list",
      input: { limit: 100 },
    });
    expect(await limit(null)).toEqual([]);
  });

  test("should leave an answer of nothing, and take a later page alone as its own rows", async () => {
    const { call, invoke, limit } = program();
    await limit(2);
    invoke.mockResolvedValueOnce(null as never);
    expect(await call("party:list", {})).toBeNull();
    await call("party:list", { cursor: 2 });
    expect(await limit(null)).toEqual([
      { channel: "party:list", shown: 2, total: 5 },
    ]);
  });

  test("should take pages read one after the other as one list", async () => {
    const { call, limit } = program();
    await limit(2);
    for (const cursor of [null, 2, 4]) await call("party:list", { cursor });
    expect(await limit(2)).toEqual([]);
  });

  test("should say so in a program without the channel", async () => {
    vi.stubGlobal("__hdQaLists", undefined);
    const { app } = fakeElectron();
    await expect(
      electronHooks(app).limitLists({} as QaPage, 2)
    ).rejects.toThrow('no "program:invoke"');
  });
});
