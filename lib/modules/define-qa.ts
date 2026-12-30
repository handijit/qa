import type {
  QaConfig,
  QaDefinition,
  QaPage,
  Severity,
  Theme,
  Viewport,
} from "../types";
import DEFAULT_ALLOW from "./default-allow";
import DEFAULT_FORMATS from "./default-formats";
import DEFAULT_TERMS from "./default-terms";
import DEFAULT_VIEWPORTS from "./default-viewports";

const SEVERITIES: readonly Severity[] = ["critical", "high", "medium", "low"];

// ui's markup: AppShell's menu is the navigation landmark's links; a primary Button carries the
// `ui-button--primary` class (CSS modules add a hash suffix).
const RULES = {
  menuItems:
    'nav a, nav [role="link"], nav [role="menuitem"], [role="navigation"] a, [role="navigation"] [role="link"]',
  bottomBarItems: "[data-qa-bottom-bar] a, [data-qa-bottom-bar] button",
  bottomBarMax: 4,
  primary: '[class*="ui-button--primary"], [data-qa-primary]',
  content: 'main, [role="main"]',
  rhythm: "var(--hd-space-4, 16px)",
  // A card's one padding (20 / 24, app-kit's token), its title's size and its corner (TASARIM §6).
  cardPadding:
    "var(--app-card-padding, var(--hd-space-5, 20px) var(--hd-space-6, 24px))",
  cardHeading: "var(--hd-type-title-4-size, 1.125rem)",
  cardRadius: "var(--hd-radius-md, 14px)",
  listPanel: ".hd-list__panel",
  references: [
    "Müşteri",
    "Tedarikçi",
    "Araç",
    "Plaka",
    "Cihaz",
    "Belge",
    "Fatura",
    "İş emri",
    "Sipariş",
    "Tahsilat",
    "Usta",
    "Personel",
  ],
  cells: false,
  balanceExempt: [] as (string | RegExp)[],
  discardDialog: '[data-testid="ui-form-discard"]',
  back: "[data-qa-back]",
  menuOpener: '[aria-label="Bölümleri aç"]',
  crumb: '.hd-shell-bar__crumb, [data-qa-crumb], nav[aria-label="Sayfa yolu"]',
  settings: '.hd-settings__nav, nav[aria-label="Ayar bölümleri"]',
};

// Action names that say what a control does, not where it goes.
const GENERIC_VERBS = [
  "Aç",
  "Kaydı aç",
  "Düzenle",
  "Göster",
  "Görüntüle",
  "Git",
  "Devam",
  "Geri",
  "Kapat",
  "Kaydet",
  "Vazgeç",
  "İleri",
  "Seç",
];

const BUTTONS = {
  selector:
    'button, a[href], [role="button"], [role="link"], [role="menuitem"], [role="tab"], input[type="button"], input[type="submit"], summary, input[type="checkbox"], input[type="radio"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitemcheckbox"], [role="menuitemradio"]',
  skip: [/^(çıkış|oturumu kapat|programı kapat|kapat ve çık)$/iu] as (
    string | RegExp
  )[],
  shell:
    'nav, [role="navigation"], header, [role="banner"], [data-qa-bottom-bar], .hd-status-bar',
  maxPerScreen: 200,
};

/** The web default: the media query for pages that follow it, `data-theme` for ui's tokens. */
const setTheme = async (page: QaPage, theme: Theme): Promise<void> => {
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate((value) => {
    document.documentElement.setAttribute("data-theme", value);
  }, theme);
};

const setViewport = async (page: QaPage, viewport: Viewport): Promise<void> => {
  await page.setViewportSize(viewport);
};

const isSize = (value: number): boolean => Number.isInteger(value) && value > 0;

/**
 * Checks a product's QA definition and fills in the defaults: the TASARIM.md section 9 terms and
 * formats, the section 10 sizes of the surface, light and dark, ui's menu and primary markup.
 * A definition that cannot run (no name, a bad size or budget, two routes with one name) throws.
 */
const defineQa = (definition: QaDefinition): QaConfig => {
  const { app } = definition;
  if (typeof app?.name !== "string" || app.name.trim() === "") {
    throw new TypeError("defineQa: app.name must be the product's name");
  }
  if (app.surface !== "desktop" && app.surface !== "web") {
    throw new TypeError(
      `defineQa: app.surface must be "desktop" or "web", received ${String(app.surface)}`
    );
  }
  const viewports = [
    ...(definition.viewports ?? DEFAULT_VIEWPORTS[app.surface]),
  ];
  const bad = viewports.find(
    ({ width, height }) => !isSize(width) || !isSize(height)
  );
  if (viewports.length === 0 || bad !== undefined) {
    throw new RangeError(
      "defineQa: viewports must be a non-empty list of whole positive sizes"
    );
  }
  const themes = definition.themes ?? ["light", "dark"];
  if (
    themes.length === 0 ||
    themes.some((theme) => theme !== "light" && theme !== "dark")
  ) {
    throw new RangeError('defineQa: themes must list "light" and/or "dark"');
  }
  const routes = definition.routes ?? [];
  const names = routes.map(({ name }) => name);
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice !== undefined)
    throw new RangeError(`defineQa: two routes are named "${twice}"`);
  for (const task of definition.tasks ?? []) {
    const { clicks, keys } = task.budget;
    if (
      !(Number.isInteger(clicks) && clicks >= 0) ||
      (keys !== undefined && !(Number.isInteger(keys) && keys >= 0))
    ) {
      throw new RangeError(
        `defineQa: task "${task.name}" needs whole, non-negative budgets`
      );
    }
  }
  const failOn = definition.failOn ?? "low";
  if (!SEVERITIES.includes(failOn)) {
    throw new RangeError(
      `defineQa: failOn must be one of ${SEVERITIES.join(", ")}`
    );
  }
  const { diff } = definition;
  return {
    app: { setTheme, setViewport, ...app },
    routes,
    tasks: definition.tasks ?? [],
    tours: definition.tours ?? null,
    imports: definition.imports ?? null,
    terms: definition.terms ?? [...DEFAULT_TERMS],
    allow: definition.allow ?? [...DEFAULT_ALLOW],
    formats: definition.formats ?? [...DEFAULT_FORMATS],
    viewports,
    themes,
    looks:
      definition.looks ??
      viewports.flatMap((viewport) =>
        themes.map((theme) => ({ viewport, theme }))
      ),
    rules: { ...RULES, ...definition.rules },
    buttons: { ...BUTTONS, ...definition.buttons },
    discover: {
      // A desktop program's screens are not addressed by URL: a link opened in place of a menu
      // click reloads the program on some other screen.
      links: app.surface === "web",
      menu: routes.length === 0,
      max: 40,
      ...definition.discover,
    },
    diff:
      diff === undefined ? null : { tolerance: 16, maxRatio: 0.001, ...diff },
    severity: definition.severity ?? {},
    targets: definition.targets ?? {},
    genericVerbs: definition.genericVerbs ?? [...GENERIC_VERBS],
    failOn,
    ...(definition.engine === undefined ? {} : { engine: definition.engine }),
    testedHere: definition.testedHere ?? [],
  };
};

export default defineQa;
