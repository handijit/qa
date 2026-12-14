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
};

/** The part of Playwright's `ElectronApplication` the hooks use. */
type QaElectronApp = {
  evaluate<R, A>(
    fn: (electron: ElectronMain, arg: A) => R | Promise<R>,
    arg: A
  ): Promise<R>;
};

/** Hooks for `defineQa({ app })` that drive an Electron program from its main process. */
type ElectronHooks = { setTheme: ThemeSetter; setViewport: ViewportSetter };

/**
 * The size and theme hooks of an Electron program: the window's content area is resized and
 * the page laid out at exactly that size, `nativeTheme.themeSource` is set, which a
 * program that owns its theme in main (`@handijitcom/electron`) follows, and the page's
 * `prefers-color-scheme` follows it too.
 */
const electronHooks = (app: QaElectronApp): ElectronHooks => ({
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
