import type {
  QaPage,
  Theme,
  ThemeSetter,
  Viewport,
  ViewportSetter,
} from "../types";

/** The part of Electron's main-process module the hooks touch. */
type ElectronMain = {
  BrowserWindow: {
    getAllWindows(): {
      isMaximized(): boolean;
      unmaximize(): void;
      setContentSize(width: number, height: number): void;
    }[];
  };
  nativeTheme: { themeSource: string };
  /**
   * Electron's `dialog`: the native file and message boxes a click may open from main. `object`,
   * not a record: Electron's own `Dialog` has no index signature (3.3.3).
   */
  dialog: object;
};

/** The part of Playwright's `ElectronApplication` the hooks use. */
type QaElectronApp = {
  evaluate<R, A>(
    fn: (electron: ElectronMain, arg: A) => R | Promise<R>,
    arg: A
  ): Promise<R>;
};

/** Hooks for `defineQa({ app })` that drive an Electron program from its main process. */
type ElectronHooks = {
  setTheme: ThemeSetter;
  setViewport: ViewportSetter;
  nativeEffects: (page: QaPage) => Promise<number>;
  pickFile: (page: QaPage, path: string) => Promise<void>;
};

/**
 * What the next open dialog answers (3.15): the path is kept in main and taken by the wrapped
 * dialog once; every other open dialog is still answered as cancelled.
 */
const keepFile = (_electron: ElectronMain, path: string): void => {
  (globalThis as { __hdQaFile?: string }).__hdQaFile = path;
};

/**
 * Counts main's native dialogs (3.3.2): the first call wraps `dialog`'s save, open and message
 * boxes so that each call is counted and answered as cancelled at once (a native box would block
 * the run, as a page's `alert` would), and every call returns the count so far. A button whose
 * effect is a save dialog ("Excel'e aktar") has an effect.
 */
const countNativeDialogs = (electron: ElectronMain): number => {
  const host = globalThis as { __hdQaNative?: number; __hdQaFile?: string };
  if (host.__hdQaNative === undefined) {
    host.__hdQaNative = 0;
    const cancelled: Record<string, unknown> = {
      showSaveDialog: { canceled: true, filePath: "" },
      showOpenDialog: { canceled: true, filePaths: [] },
      showMessageBox: { response: 0, checkboxChecked: false },
    };
    const dialog = electron.dialog as Record<string, unknown>;
    for (const [name, answer] of Object.entries(cancelled)) {
      const count = (): void => {
        host.__hdQaNative = (host.__hdQaNative as number) + 1;
      };
      dialog[name] = async () => {
        count();
        const file = host.__hdQaFile;
        if (name !== "showOpenDialog" || file === undefined) return answer;
        delete host.__hdQaFile;
        return { canceled: false, filePaths: [file] };
      };
      dialog[`${name}Sync`] = () => {
        count();
        return name === "showMessageBox" ? 0 : undefined;
      };
    }
  }
  return host.__hdQaNative;
};

/**
 * The size and theme hooks of an Electron program: the window's content area is resized and
 * the page laid out at exactly that size, `nativeTheme.themeSource` is set, which a
 * program that owns its theme in main (`@handijitcom/electron`) follows, and the page's
 * `prefers-color-scheme` follows it too.
 */
const electronHooks = (app: QaElectronApp): ElectronHooks => ({
  nativeEffects: async (): Promise<number> =>
    app.evaluate(countNativeDialogs, undefined),
  pickFile: async (_page: QaPage, path: string): Promise<void> => {
    // The dialogs are wrapped by the first count.
    await app.evaluate(countNativeDialogs, undefined);
    await app.evaluate(keepFile, path);
  },
  setViewport: async (page: QaPage, viewport: Viewport): Promise<void> => {
    await app.evaluate(({ BrowserWindow }, size) => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (window.isMaximized()) window.unmaximize();
        window.setContentSize(size.width, size.height);
      }
    }, viewport);
    // The operating system caps a window at the screen's work area (a laptop cannot show
    // 1920 × 1080): the page is laid out at the exact size regardless.
    await page.setViewportSize(viewport);
  },
  setTheme: async (page: QaPage, theme: Theme): Promise<void> => {
    await app.evaluate(({ nativeTheme }, source) => {
      nativeTheme.themeSource = source;
    }, theme);
    // Playwright emulates a light colour scheme in every window it drives; the page must see
    // the scheme main now uses.
    await page.emulateMedia({ colorScheme: theme });
  },
});

export type { ElectronHooks, ElectronMain, QaElectronApp };
export default electronHooks;
