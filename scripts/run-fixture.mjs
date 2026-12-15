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
  "Kabuk | menu.count",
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
});

const report = await runQa(page, qa, { out: OUT });
await browser.close();

const found = new Set(
  report.findings.map((finding) => `${finding.screen} | ${finding.rule}`)
);
const missing = EXPECTED.filter((key) => !found.has(key));
const extra = [...found].filter((key) => !EXPECTED.includes(key));
console.log(
  `${report.findings.length} findings, ${report.screens.length} screens, report in ${OUT}`
);
for (const task of report.tasks) {
  console.log(
    `task ${task.name}: ${task.clicks} clicks, ${task.keys} keys, ${task.passed ? "passed" : "failed"}`
  );
}
for (const key of missing) console.error(`missing: ${key}`);
for (const key of extra) console.error(`unexpected: ${key}`);
if (missing.length > 0 || extra.length > 0 || report.exitCode !== 1)
  process.exit(1);
console.log("fixture: every planted defect found, nothing else");
