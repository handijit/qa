// Runs the built package against the fixture app in a real Chromium: every planted defect must
// be found, and nothing else. A local check of the whole chain (the package's own CI runs unit
// tests only, NPM_PACKAGE.md section 12). Run `npm run build` first; writes to qa-report/fixture.
//   node scripts/run-fixture.mjs [--headed]
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { chromium } from "@playwright/test";

import { defineQa, runQa } from "../build/index.mjs";

const ROOT = join(import.meta.dirname, "..");
const URL = `${pathToFileURL(join(ROOT, "fixtures/app/index.html")).href}#/bugun`;
const OUT = join(ROOT, "qa-report/fixture");

// screen | rule: the planted defects (fixtures/app/index.html).
const EXPECTED = [
  "İş emirleri | text.raw-key",
  "İş emirleri | text.raw-value",
  "İş emirleri | format.money",
  "İş emirleri | format.date",
  "Kabuk | text.forbidden",
  "Hesaplar | text.forbidden",
  "Hesaplar | primary.count",
  "Hesaplar | button.no-effect",
  "Hesaplar | error.page",
  "Hesaplar | text.english",
  "Raporlar | overflow.page",
  "Raporlar | overflow.clipped-text",
  "Raporlar | overflow.offscreen-control",
  "Raporlar | button.failed",
  "Raporlar | text.report-code",
  "Raporlar | format.money",
  "Görev: Müşteri ekle (dar bütçe) | task.over-budget",
  "Görev: Yanlış ekranda biten | task.wrong-screen",
];

const browser = await chromium.launch({
  headless: !process.argv.includes("--headed"),
});
// The window starts narrower than the first size, as on a CI runner: the menu is collapsed
// until the run sets the size.
const page = await browser.newPage({ viewport: { width: 600, height: 700 } });
await page.goto(URL);

const addCustomer = async (target) => {
  await target.getByRole("button", { name: "Yeni müşteri" }).click();
  await target.getByLabel("Ad").fill("Mehmet Kaya");
  await target.getByLabel("Telefon").fill("05329000000");
  await target.getByRole("button", { name: "Kaydet" }).click();
};

const qa = defineQa({
  app: { name: "QA fixture", surface: "web" },
  routes: [
    { name: "Bugün", open: { menu: "Bugün" } },
    {
      name: "Müşteriler",
      open: { menu: "Müşteriler" },
      dialogs: [
        {
          name: "Yeni müşteri",
          open: (target) =>
            target.getByRole("button", { name: "Yeni müşteri" }).click(),
        },
      ],
    },
    { name: "İş emirleri", open: { menu: "İş emirleri" }, tabs: ["Tümü"] },
    { name: "Hesaplar", open: { menu: "Hesaplar" } },
    { name: "Raporlar", open: { menu: "Raporlar" } },
    { name: "Ayarlar", open: { menu: "Ayarlar" } },
  ],
  tasks: [
    {
      // Runs after the sentinel has clicked every setting: each must be back as it was.
      name: "Ayarlar değişmeden kaldı",
      start: "Bugün",
      budget: { clicks: 0 },
      run: async () => undefined,
      end: { text: "Lastik oteli: açık · Hatırlatma: açık · Kâğıt: A4" },
    },
    {
      name: "Müşteri ekle",
      start: "Müşteriler",
      budget: { clicks: 4, keys: 30 },
      run: addCustomer,
      end: { heading: "Müşteriler", text: "Mehmet Kaya" },
      within: ["#/musteriler"],
    },
    {
      name: "Müşteri ekle (dar bütçe)",
      start: "Müşteriler",
      budget: { clicks: 1 },
      run: addCustomer,
    },
    {
      name: "Yanlış ekranda biten",
      start: "Bugün",
      budget: { clicks: 3 },
      run: (target) => target.getByRole("link", { name: "Raporlar" }).click(),
      end: { heading: "Bugün" },
    },
  ],
  discover: { links: false },
  // The order rules have their own fixture (order.html): this one has no content pane.
  rules: { content: "[data-qa-order-pane]" },
});

const report = await runQa(page, qa, { out: OUT });

// The desktop fixture: a program shell exactly the window (fixtures/app/desktop.html).
const DESKTOP_OUT = join(ROOT, "qa-report/fixture-desktop");
const DESKTOP_EXPECTED = [
  "Raporlar | layout.document-scroll",
  "Bugün | button.wrong-target",
  "Rehber turları | tour.none",
  "İçe aktarma | import.none",
];
const desktopPage = await browser.newPage({
  viewport: { width: 900, height: 600 },
});
await desktopPage.goto(
  `${pathToFileURL(join(ROOT, "fixtures/app/desktop.html")).href}#/bugun`
);
const desktopReport = await runQa(
  desktopPage,
  defineQa({
    app: { name: "QA desktop fixture", surface: "desktop" },
    viewports: [{ width: 1280, height: 800 }],
    rules: { content: "[data-qa-order-pane]" },
    targets: { "Anahtar gir": "Lisans" },
    // "Raporlara git" lands on "Raporlar" by its name, "Anahtar gir" on its declared section,
    // the tile on its tab; "Destek al" names nothing it lands on and must be reported.
  }),
  { out: DESKTOP_OUT }
);

// The order rules (TASARIM §6): a clean record, one with every planted order defect, and
// a narrower page (fixtures/app/order.html).
const ORDER_OUT = join(ROOT, "qa-report/fixture-order");
const ORDER_EXPECTED = [
  "Bozuk kayıt | layout.hidden-print",
  "Bozuk kayıt | layout.bare-content",
  "Bozuk kayıt | layout.touching-blocks",
  "Bozuk kayıt | layout.single-tab",
  "Bozuk kayıt | layout.overlap",
  "Bozuk kayıt | layout.clipped-placeholder",
  "Bozuk kayıt | link.reference-text",
  "Dar sayfa | layout.content-width",
];
const orderPage = await browser.newPage({
  viewport: { width: 1280, height: 800 },
});
await orderPage.goto(
  `${pathToFileURL(join(ROOT, "fixtures/app/order.html")).href}#/temiz`
);
const orderReport = await runQa(
  orderPage,
  defineQa({
    app: { name: "QA order fixture", surface: "desktop" },
    viewports: [{ width: 1280, height: 800 }],
    themes: ["light"],
    routes: [
      { name: "Temiz kayıt", open: { menu: "Temiz kayıt" } },
      { name: "Bozuk kayıt", open: { menu: "Bozuk kayıt" } },
      { name: "Dar sayfa", open: { menu: "Dar sayfa" } },
      { name: "Temiz 2", open: { menu: "Temiz kayıt" } },
    ],
  }),
  { out: ORDER_OUT, checks: ["tour"] }
);

// A page under the programs' own policy (fixtures/app/csp): no probe writes what it refuses, and the
// wide scroll bar of the watched strip of tabs is really there.
const CSP_OUT = join(ROOT, "qa-report/fixture-csp");
const CSP_TYPES = { html: "text/html", css: "text/css", js: "text/javascript" };
// Playwright hides a headless browser's scroll bars; an Electron window has them.
const cspBrowser = await chromium.launch({
  headless: !process.argv.includes("--headed"),
  ignoreDefaultArgs: ["--hide-scrollbars"],
});
const cspPage = await cspBrowser.newPage({
  viewport: { width: 1280, height: 800 },
});
const cspRefusals = [];
cspPage.on("console", (message) => {
  if (message.text().includes("Content Security Policy"))
    cspRefusals.push(message.text());
});
await cspPage.route("http://csp.test/**", (route) => {
  const path = new globalThis.URL(route.request().url()).pathname;
  const file = path === "/" ? "/index.html" : path;
  return route.fulfill({
    path: join(ROOT, "fixtures/app/csp", file),
    contentType: CSP_TYPES[file.split(".").at(-1)],
    headers: {
      "content-security-policy":
        "default-src 'self'; script-src 'self'; style-src 'self'",
    },
  });
});
await cspPage.goto("http://csp.test/#/kayitlar");
await runQa(
  cspPage,
  defineQa({
    app: { name: "QA CSP fixture", surface: "desktop" },
    viewports: [{ width: 1280, height: 800 }],
    themes: ["light"],
    routes: [{ name: "Kayıtlar", open: { menu: "Kayıtlar" } }],
    rules: { content: "[data-qa-order-pane]" },
  }),
  { out: CSP_OUT, checks: ["tour"] }
);
const barWidths = await cspPage.evaluate(() => globalThis.barWidths);
const sheetsLeft = await cspPage.evaluate(
  () => document.adoptedStyleSheets.length
);
await cspBrowser.close();
await browser.close();

const check = (name, result, expected, out) => {
  const found = new Set(
    result.findings.map((finding) => `${finding.screen} | ${finding.rule}`)
  );
  const missing = expected.filter((key) => !found.has(key));
  const extra = [...found].filter((key) => !expected.includes(key));
  console.log(
    `${name}: ${result.findings.length} findings, ${result.screens.length} screens, report in ${out}`
  );
  for (const task of result.tasks) {
    console.log(
      `task ${task.name}: ${task.clicks} clicks, ${task.keys} keys, ${task.passed ? "passed" : "failed"}`
    );
  }
  for (const key of missing) console.error(`${name} missing: ${key}`);
  for (const key of extra) console.error(`${name} unexpected: ${key}`);
  return missing.length === 0 && extra.length === 0 && result.exitCode === 1;
};

const web = check("web", report, EXPECTED, OUT);
const desktop = check("desktop", desktopReport, DESKTOP_EXPECTED, DESKTOP_OUT);
const order = check("order", orderReport, ORDER_EXPECTED, ORDER_OUT);
const csp =
  cspRefusals.length === 0 && barWidths.includes(15) && sheetsLeft === 0;
console.log(
  `csp: ${cspRefusals.length} refusals, scroll bar ${barWidths.join(", ")} px, ${sheetsLeft} sheets left`
);
for (const refusal of new Set(cspRefusals)) console.error(`csp: ${refusal}`);
if (!web || !desktop || !order || !csp) process.exit(1);
console.log("fixture: every planted defect found, nothing else");
