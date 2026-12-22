# @handijitcom/qa

[![npm](https://img.shields.io/npm/v/@handijitcom/qa)](https://www.npmjs.com/package/@handijitcom/qa)
[![license](https://img.shields.io/npm/l/@handijitcom/qa)](./LICENSE)

The acceptance gates of Han Dijit's design standard (TASARIM.md section 12) as tools a Playwright
test runs in CI, for an Electron program or a web panel: a screen tour with screenshots in every
size and theme, overflow and clipping checks, an every-button sentinel, click-budget tasks,
forbidden-term and format scans, the menu and primary-button rules, and one JSON and Markdown
report with a severity per finding and an exit code.

- Zero runtime dependencies. Playwright is not imported: the runner takes the `page` your test
  already has (a browser page, or `electronApp.firstWindow()`), typed structurally.
- One pass per screen reads layout, texts, menu, primary buttons, controls and links in the page.
- Turkish defaults from the standard: forbidden words, technical traces, money, date, phone,
  plate and percent formats, the size set per surface, light and dark.
- 100 % test coverage (unit tests in Node and jsdom); a fixture app with one planted defect per
  gate is checked in a real Chromium by `npm run fixture`.

## Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [What is checked](#what-is-checked)
- [API](#api)
- [Electron](#electron)
- [Known limits](#known-limits)
- [Breaking changes](#breaking-changes)
- [Contributing](#contributing)
- [Releasing](#releasing)

## Requirements

Node.js 24 or newer; `@playwright/test` 1.62 or newer in the consuming project.

## Installation

```sh
npm install --save-dev @handijitcom/qa
```

## Quick start

```ts
// tests/e2e/qa.e2e.ts
import { expect, test } from "@playwright/test";
import { assertQaPassed, defineQa, runQa } from "@handijitcom/qa";

const qa = defineQa({
  app: {
    name: "Han Dijit paneli",
    surface: "web",
    url: "http://localhost:3000/",
  },
  routes: [
    { name: "Bugün", open: "/" },
    {
      name: "Müşteriler",
      open: { menu: "Müşteriler" },
      tabs: ["Tümü"],
      dialogs: [
        {
          name: "Yeni müşteri",
          open: (page) =>
            page.getByRole("button", { name: "Yeni müşteri" }).click(),
        },
      ],
    },
  ],
  tasks: [
    {
      name: "G1 Müşteri ekle",
      start: "Müşteriler",
      budget: { clicks: 4, keys: 40 },
      run: async (page) => {
        await page.getByRole("button", { name: "Yeni müşteri" }).click();
        await page.getByLabel("Ad").fill("Mehmet Kaya");
        await page.getByRole("button", { name: "Kaydet" }).click();
      },
      end: { text: "Mehmet Kaya" },
    },
  ],
});

test("QA gates", async ({ page }) => {
  test.setTimeout(30 * 60_000);
  await page.goto("http://localhost:3000/");
  const report = await runQa(page, qa, { out: "qa-report" });
  assertQaPassed(report); // fails the test, and so the CI job, while any finding is left
});
```

`qa-report/` then holds `report.json`, `report.md`, `index.html` (the contact sheet),
`shots/` and, with a baseline, `diffs/`. Each run empties `shots/` and `diffs/` first, so they hold
that run's images only (keep a baseline in a folder of its own). Upload it as a CI artifact.

## What is checked

| Gate                    | Rules (finding ids)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Default severity                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Guided tours (3.4)      | with `tours: { open }`: every tour Yardım lists run to its end; `tour.step-missing` (a step's target missing or hidden), `tour.empty`, `tour.failed`, `tour.endless`; 3.5: `tour.motion-still` (a step's animation with no running loop) and `tour.motion-alike` (two animation kinds drawn alike)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | high                                                                        |
| Screen tour             | every route, tab and dialog × sizes × themes; `tour.unreachable`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | high                                                                        |
| Layout (desktop)        | `layout.document-scroll`: the document scrolls; the shell must be exactly the window, only panes scroll (excess px and the culprit element)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | high                                                                        |
| Order (3.1)             | The order rules of TASARIM §6. `layout.bare-content`: visible text or a control whose nearest painted background is the content pane's ground, outside the page's heading block and the tab list. `layout.touching-blocks`: a card, table, toolbar, totals block or tab list above another closer than the rhythm, measured between what is drawn. `layout.content-width`: a page's left or right edge differs from most screens at that size. `layout.hidden-print`: a menu holds Yazdır or PDF while no Yazdır button is in sight (each menu button is opened once per screen). `layout.single-tab`: a tab strip of one tab. `layout.clipped-placeholder`: a field's hint wider than the field. `link.reference-text` (3.2): a `ReadOnlyValue` labelled as another record (`rules.references`) whose value is no link. `layout.card-padding` (3.6): text, a control or a framed block inside a card (a frame with the card's corner, `rules.cardRadius`) closer to the card's border than its padding (`rules.cardPadding`: the top for above and below, the left for beside); a table runs edge to edge. `layout.card-heading` (3.6): a heading below level 1 in a card larger than a card title (`rules.cardHeading`, 18 px). `layout.card-actions` (3.7): side-by-side cards of one row and height whose last control-only blocks end at different heights. `layout.overlap` (3.10): visible text or a control drawn over another (a column too narrow for its content); what is placed on a ground of its own (dialog, menu, sticky header, badge) or over a field (unit, icon) is meant | medium; `layout.hidden-print`, `layout.overlap`, `link.reference-text` high |
| Overflow                | `overflow.page` (sideways scroll), `overflow.clipped-text` (cut, no ellipsis), `overflow.ellipsis-no-tooltip`, `overflow.offscreen-control` (off the window, under a fixed frame or dialog, cut by an ancestor)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | medium, medium, medium, high                                                |
| Every button            | each enabled control (toggles included, then put back: `button.not-restored`) clicked from a fresh start of its screen: `button.no-effect` (no DOM change, navigation, popup, download, file chooser or native dialog), `button.failed`, `button.wrong-target` (a navigating control must land on the screen it names, or on its `targets` entry), plus errors and new technical texts after the click                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | high                                                                        |
| Errors                  | `error.page` (uncaught), `error.console`, `error.crash`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | high, high, critical                                                        |
| Tasks                   | `task.failed`, `task.over-budget` (clicks, keystrokes), `task.wrong-screen`, `task.left-path`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | critical, high                                                              |
| Texts                   | `text.forbidden`, `text.raw-key` (`foo.bar`), `text.raw-value` (`undefined`, `NaN`, `[object Object]`), `text.id-code`, `text.report-code` (`R10 ·`), `text.english`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | high                                                                        |
| Balance (3.3)           | `text.balance-label` (a bare "Bakiye" label or column), `format.negative-money` (a signed amount): a balance reads "X TL borçlu", "X TL alacaklı" or "—"; `rules.balanceExempt` keeps a till's screens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | high                                                                        |
| Back and Enter (3.8)    | desktop: `nav.back-missing` (no Back, `rules.back`, on a screen), `nav.back-history` (open a menu screen, then another, Back must show the first again), `nav.crumb-arrow` (an icon or arrow in the crumb, `rules.crumb`); a dialog screen: `form.enter-no-action` (Enter in its first one-line field did nothing), `form.enter-focus` (a refused save left the focus off the first invalid field)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | high                                                                        |
| Dates and numbers (3.9) | `format.date-locale` (a date field while the page is not Turkish), `format.ungrouped-number` (a bare quantity of 4+ digits in a field; codes, years, phones and `data-qa-code` excepted); `qaLaunchEnv()` / `QA_LAUNCH_ARGS` launch a program in Turkish and Europe/Istanbul                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | high / medium                                                               |
| Formats                 | `format.money` (`1.234,56 TL`; a marked amount may be in another currency, `1.234,56 USD`), `format.date` (`15.12.2026`), `format.phone` (`0532 900 00 00`), `format.plate` (`34 ABC 123`), `format.percent` (`%18`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | medium                                                                      |
| Menu                    | `menu.bottom-bar` (≤ 4 + Daha fazla at ≤ 640 px)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | high                                                                        |
| Primary                 | `primary.count` (one per view; an open dialog is its own view)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | high                                                                        |
| Diff                    | `diff.pixels`, `diff.size` against a baseline folder                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | low                                                                         |

The shell's (menu, header) texts are reported once, as the screen "Kabuk". `failOn` (default
`low`) decides which findings fail the run: the standard clears every finding before a release.

## API

### `defineQa(definition): QaConfig`

| Field             | Type                                                                                                                                     | Default                                                                                                                |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `app`             | `{ name, surface: "desktop" \| "web", url?, setTheme?, setViewport?, reset? }`                                                           | required; web theme = media emulation + `data-theme`, size = `setViewportSize`                                         |
| `routes`          | `{ name, open: url \| { menu } \| (page) => …, tabs?, dialogs? }[]`                                                                      | `[]` (then the menu's items)                                                                                           |
| `tasks`           | `{ name, budget: { clicks, keys? }, start?, run, end?, within? }[]`                                                                      | `[]`                                                                                                                   |
| `terms` / `allow` | `TermRule[]` / `(string \| RegExp)[]`                                                                                                    | `DEFAULT_TERMS` / `DEFAULT_ALLOW`                                                                                      |
| `formats`         | `FormatRule[]`                                                                                                                           | `DEFAULT_FORMATS`                                                                                                      |
| `viewports`       | `Viewport[]`                                                                                                                             | `DEFAULT_VIEWPORTS[surface]`                                                                                           |
| `themes`          | `("light" \| "dark")[]`                                                                                                                  | both                                                                                                                   |
| `rules`           | `{ menuItems, bottomBarItems, bottomBarMax, primary, content, rhythm, cardPadding, cardHeading, cardRadius, references, balanceExempt }` | ui markup, 4, `main, [role="main"]`, `var(--hd-space-4, 16px)`                                                         |
| `buttons`         | `{ selector, skip, shell, maxPerScreen }`                                                                                                | buttons, links, tabs, menu items; skips quit and sign out; 40                                                          |
| `discover`        | `{ links, menu, max }`                                                                                                                   | links on the web only; menu when no routes; 40                                                                         |
| `diff`            | `{ baseline, tolerance?, maxRatio? }`                                                                                                    | off; 16; 0.001                                                                                                         |
| `targets`         | `Record<label, screen>`                                                                                                                  | `{}`: a navigating control lands on the screen it names                                                                |
| `genericVerbs`    | `string[]`                                                                                                                               | Aç, Düzenle, Göster, Görüntüle, Git, Devam, Geri, Kapat, Kaydet, Vazgeç, İleri, Seç: names held only to open something |
| `severity`        | `Record<ruleOrFamily, Severity>`                                                                                                         | TASARIM section 12                                                                                                     |
| `failOn`          | `Severity`                                                                                                                               | `"low"`                                                                                                                |

Tabs and menu labels match exactly first, then as the label followed by a count badge only:
`tabs: ["Yeni"]` opens "Yeni 3" or "Bekleyen (12)"-style counted tabs, never "Yeni müşteri".

A definition that cannot run (no name, a bad size, a negative budget, two routes with one name)
throws.

### `runQa(page, config, { out, checks? }): Promise<QaReport>`

`checks` picks `"tour"`, `"buttons"`, `"tasks"` (default all). The report has `summary`,
`screens` (with shot files), `tasks` (clicks, keys, budget, passed), `findings` (most severe
first; one finding per problem with the other sizes and themes in `alsoIn`) and `exitCode`.

### Others

- `assertQaPassed(report)` throws with the first 20 findings when `exitCode` is 1.
- `renderMarkdown(report)` returns the Markdown report.
- `scanText(units, options?)` runs the text and format rules on `{ text, where }[]`.
- `electronHooks(electronApp)` returns `{ setViewport, setTheme, nativeEffects }` for an Electron program; `nativeEffects` counts main's native save, open and message boxes (answered as cancelled) as a click's effect (3.3.2).

## Electron

```ts
const app = await _electron.launch({ args: ["."] });
const page = await app.firstWindow();
const qa = defineQa({
  app: { name: "Oto Servis", surface: "desktop", ...electronHooks(app) },
});
const report = await runQa(page, qa, { out: "qa-report" });
```

`electronHooks` resizes the window's content area and lays the page out at exactly that size
(a screen smaller than 1920 × 1080 caps the window, not the page), and sets
`nativeTheme.themeSource` and the page's colour scheme, which a program built on
`@handijitcom/electron` follows (Playwright otherwise forces a light scheme). A desktop
program's screenshots are the window; a web page's are the whole page. Before every shot the
pointer is moved off the page, so no control is photographed or measured in its hover state (the
last click's, or the computer's own cursor resting over the window).

## Known limits

- The sentinel clicks each control from a fresh start of its screen (`app.reset`, then the
  route): run it on sandbox data. A click that only opens a native OS dialog shows no effect
  in the page: ui marks such controls `data-qa-native` and the sentinel leaves them alone;
  skip any other by label (`buttons.skip`).
- An amount is recognised by its currency, or by ui's `data-qa-kind="money"` mark (then it
  must end with " TL"); an unmarked amount without a currency is not seen.
- Layout checks read the rendered boxes; a formatted value split over several elements is read
  per element.
- The package's own tests are unit tests (NPM_PACKAGE.md section 12); the real-browser chain is
  checked locally with `npm run build && npm run fixture`.

## Breaking changes

| 1.0.0                                                 | 2.0.0                                               |
| ----------------------------------------------------- | --------------------------------------------------- |
| Electron sizes: the window only, capped by the screen | the window, and the page laid out at the exact size |
| Sentinel: clicked a chosen radio                      | leaves it alone                                     |

## Contributing

```sh
npm install
npm run verify    # lint, typecheck, tests (100 % coverage), build, size, publint, attw, smoke
npm run fixture   # the built package against fixtures/app in Chromium
```

## Releasing

Update `CHANGELOG.md`, bump the version, push to `master`: the publish workflow verifies,
publishes with provenance using the repository's `NPM_ACCESS_TOKEN` secret, tags `v<version>`
and creates the GitHub Release.

## License

MIT
