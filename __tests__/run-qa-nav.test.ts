import { afterAll, beforeEach, describe, expect, test } from "vitest";

import { qaFolder, removeQaFolders } from "../lib/modules/qa-folder";
import defineQa from "../lib/modules/define-qa";
import runQa from "../lib/modules/run-qa";
import type { CheckGroup, QaDefinition, QaReport } from "../lib/types";
import { asPage, FakePage } from "./support/fake-page";

afterAll(removeQaFolders);

let out: string;
beforeEach(() => {
  out = qaFolder("qa-nav-");
});

const run = (
  fake: FakePage,
  definition: Partial<QaDefinition> = {},
  surface: "desktop" | "web" = "desktop",
  checks: CheckGroup[] = ["tour"]
): Promise<QaReport> =>
  runQa(
    asPage(fake),
    defineQa({
      app: { name: "Fake", surface },
      viewports: [{ width: 1280, height: 800 }],
      themes: ["light"],
      discover: { links: false },
      ...definition,
    }),
    { out, checks }
  );

const rules = (report: QaReport): string[] =>
  report.findings.map((finding) => `${finding.screen} | ${finding.rule}`);

const MENU = [
  { name: "Bugün", open: { menu: "Bugün" } },
  { name: "Müşteriler", open: { menu: "Müşteriler" } },
];

describe("runQa: Back, the crumb and Enter (3.8, TASARIM §2 and §5)", () => {
  test("a program with Back on every screen, walking the history, passes", async () => {
    const fake = new FakePage(
      { Bugün: { url: "app://x/#/" }, Müşteriler: { url: "app://x/#/m" } },
      "Bugün",
      ["Bugün", "Müşteriler"]
    );
    expect(rules(await run(fake, { routes: MENU }))).toEqual([]);
  });

  test("a missing Back, an arrow in the crumb and a Back to a fixed page are findings", async () => {
    const fake = new FakePage(
      {
        Bugün: { url: "app://x/#/", nav: { back: null } },
        Müşteriler: {
          url: "app://x/#/m",
          nav: { crumbArrow: "← Bugün", unknownSections: ["Personel"] },
          back: "Ayarlar",
        },
        Ayarlar: { url: "app://x/#/a" },
      },
      "Bugün",
      ["Bugün", "Müşteriler"]
    );
    expect(rules(await run(fake, { routes: MENU })).sort()).toEqual([
      "Bugün | nav.back-missing",
      "Müşteriler | nav.back-history",
      "Müşteriler | nav.crumb-arrow",
      "Müşteriler | settings.unknown-section",
    ]);
  });

  test("a Back that cannot be clicked is a finding; a web page is not checked", async () => {
    const screens = {
      Bugün: { url: "app://x/#/", nav: { back: null } },
      Müşteriler: { url: "app://x/#/m", back: "fail" },
    };
    const fake = new FakePage(screens, "Bugün", ["Bugün", "Müşteriler"]);
    expect(rules(await run(fake, { routes: MENU }))).toContain(
      "Müşteriler | nav.back-history"
    );
    const web = new FakePage(screens, "Bugün", ["Bugün", "Müşteriler"]);
    expect(rules(await run(web, { routes: MENU }, "web"))).toEqual([]);
  });

  test("Back is not looked for behind a dialog, and screens of one heading are not compared", async () => {
    const fake = new FakePage(
      {
        Bugün: {
          url: "app://x/#/",
          heading: "Ana",
          nav: { back: null, hasDialog: true },
        },
        Müşteriler: { url: "app://x/#/m", heading: "Ana", back: "Bugün" },
      },
      "Bugün",
      ["Bugün", "Müşteriler"]
    );
    expect(rules(await run(fake, { routes: MENU }))).toEqual([]);
  });

  test("Enter in a dialog's field: nothing happening and the focus left behind are findings", async () => {
    const dialogRoute = (name: string, target: string) => ({
      name,
      open: { menu: "Bugün" },
      dialogs: [
        {
          name: "Yeni",
          open: async () => {
            fake.current = target;
          },
        },
      ],
    });
    const fake: FakePage = new FakePage(
      {
        Bugün: { url: "app://x/#/" },
        Ölü: { url: "app://x/#/1", escapeTo: "Bugün", form: { field: "Ad" } },
        Odak: {
          url: "app://x/#/2",
          escapeTo: "Bugün",
          form: {
            field: "Ad",
            enter: { mutate: true },
            reading: { hasInvalid: true },
          },
        },
        Kayıt: {
          url: "app://x/#/3",
          escapeTo: "Bugün",
          form: {
            field: "Ad",
            enter: { go: "Bugün" },
            reading: { isOpen: false },
          },
        },
        Doğru: {
          url: "app://x/#/4",
          escapeTo: "Bugün",
          form: {
            field: "Ad",
            enter: { mutate: true },
            reading: { hasInvalid: true, isFocusOnFirstInvalid: true },
          },
        },
        Alansız: {
          url: "app://x/#/5",
          escapeTo: "Bugün",
          form: { field: null },
        },
      },
      "Bugün",
      ["Bugün"]
    );
    const report = await run(fake, {
      routes: [
        dialogRoute("A", "Ölü"),
        dialogRoute("B", "Odak"),
        dialogRoute("C", "Kayıt"),
        dialogRoute("D", "Doğru"),
        dialogRoute("E", "Alansız"),
      ],
    });
    expect(rules(report).filter((rule) => rule.includes("form."))).toEqual([
      "A › Yeni | form.enter-no-action",
      "B › Yeni | form.enter-focus",
    ]);
    expect(fake.pressed).toContain("Enter");
  });

  test("3.8.2: Enter runs after the tour; a dialog gone by then or without a field is skipped", async () => {
    let opens = 0;
    const fake: FakePage = new FakePage(
      {
        Bugün: { url: "app://x/#/" },
        Var: { url: "app://x/#/1", escapeTo: "Bugün", form: { field: "Ad" } },
        Yok: { url: "app://x/#/2", escapeTo: "Bugün", form: { field: null } },
      },
      "Bugün",
      ["Bugün"]
    );
    const report = await run(fake, {
      routes: [
        {
          name: "A",
          open: { menu: "Bugün" },
          dialogs: [
            {
              name: "Yeni",
              open: async () => {
                opens += 1;
                fake.current = opens === 1 ? "Var" : "Yok";
              },
            },
          ],
        },
        {
          name: "B",
          open: { menu: "Bugün" },
          dialogs: [
            {
              name: "Gider",
              open: async () => {
                opens += 1;
                if (opens > 3) throw new Error("gone");
                fake.current = "Var";
              },
            },
          ],
        },
      ],
    });
    expect(report.findings.filter((f) => f.rule.startsWith("form."))).toEqual(
      []
    );
    expect(fake.pressed).not.toContain("Enter");
  });
});

describe("runQa: Enter and typing on one record", () => {
  test("typing opens its dialog before Enter saves in it and takes its button away", async () => {
    const fake: FakePage = new FakePage(
      {
        Müşteri: { url: "app://x/#/1" },
        Tahsilat: {
          url: "app://x/#/1",
          escapeTo: "Müşteri",
          form: { field: "Tutar", enter: { mutate: true, go: "Müşteri" } },
        },
      },
      "Müşteri",
      ["Müşteri"]
    );
    let refused = 0;
    let opened = 0;
    const collect = {
      name: "Tahsil et",
      open: async () => {
        if (fake.pressed.includes("Enter")) {
          refused += 1;
          throw new Error("Düğme yok: hesap kapalı");
        }
        opened += 1;
        fake.current = "Tahsilat";
      },
    };
    await run(
      fake,
      {
        routes: [
          { name: "Müşteri", open: { menu: "Müşteri" }, dialogs: [collect] },
        ],
      },
      "desktop",
      ["tour", "typing"]
    );
    expect(fake.pressed).toContain("Enter");
    // The tour, the typing and the Enter check itself.
    expect(opened).toBeGreaterThanOrEqual(3);
    expect(refused).toBe(0);
  });
});

describe("runQa: dates and numbers (3.9)", () => {
  test("a date field not in Turkish and an ungrouped quantity are findings", async () => {
    const fake = new FakePage(
      {
        Bugün: {
          url: "app://x/#/",
          fields: {
            language: "en-US",
            dateFields: 1,
            ungrouped: [{ label: "Kilometre", text: "48250" }],
          },
        },
        Müşteriler: {
          url: "app://x/#/m",
          fields: { dateFields: 1, ungrouped: [{ label: "", text: "1234" }] },
        },
      },
      "Bugün",
      ["Bugün", "Müşteriler"]
    );
    const report = await run(fake, { routes: MENU });
    expect(
      report.findings
        .filter((finding) => finding.rule.startsWith("format."))
        .map(
          (finding) => `${finding.screen} | ${finding.rule} | ${finding.target}`
        )
    ).toEqual([
      "Bugün | format.date-locale | en-US",
      "Bugün | format.ungrouped-number | Kilometre",
      "Müşteriler | format.ungrouped-number | 1234",
    ]);
  });

  test("qaLaunchEnv: Turkish and Istanbul's time, never ELECTRON_RUN_AS_NODE", async () => {
    const { qaLaunchEnv, QA_LAUNCH_ARGS } = await import("../lib/index");
    expect(
      qaLaunchEnv(
        { PATH: "/bin", ELECTRON_RUN_AS_NODE: "1", NONE: undefined },
        { X: "1" }
      )
    ).toEqual({
      PATH: "/bin",
      TZ: "Europe/Istanbul",
      LANG: "tr_TR.UTF-8",
      LC_ALL: "tr_TR.UTF-8",
      X: "1",
    });
    expect(qaLaunchEnv().TZ).toBe("Europe/Istanbul");
    expect(QA_LAUNCH_ARGS[0]).toBe("--lang=tr-TR");
  });
});

describe("runQa: the strip of tabs stands still (3.27)", () => {
  test("a strip that moves and a count that goes are findings, once a run", async () => {
    const fake = new FakePage(
      {
        Bugün: { url: "app://x/#/", tabMoves: "fail" },
        Kasa: { url: "app://x/#/k", search: { x: 330, w: 320 } },
        Raporlar: { url: "app://x/#/r", search: { x: 330.4, w: 320 } },
        Müşteriler: {
          url: "app://x/#/m",
          search: { x: 412, w: 320 },
          tabs: { Borçlu: "Borçlular" },
          tabMoves: [
            {
              rule: "layout.tabs-move",
              target: "Borçlu",
              detail: '"Tümü" yatay 20 → 75 px',
            },
            { rule: "layout.tab-count", target: "Borçlu", detail: "Tümü" },
          ],
        },
        Borçlular: { url: "app://x/#/b" },
      },
      "Bugün",
      ["Bugün", "Kasa", "Raporlar", "Müşteriler"]
    );
    const report = await run(fake, {
      routes: [
        { name: "Bugün", open: { menu: "Bugün" } },
        { name: "Kasa", open: { menu: "Kasa" } },
        { name: "Raporlar", open: { menu: "Raporlar" } },
        {
          name: "Müşteriler",
          open: { menu: "Müşteriler" },
          tabs: ["Borçlu"],
          dialogs: [{ name: "Yeni", open: () => Promise.resolve() }],
        },
      ],
      themes: ["light", "dark"],
    });
    expect(
      report.findings.filter(({ rule }) =>
        /^layout\.(?:tab|search)/u.test(rule)
      )
    ).toMatchObject([
      { screen: "Müşteriler", severity: "high", target: "Borçlu" },
      { screen: "Müşteriler", severity: "high", detail: "Tümü" },
      {
        screen: "Müşteriler",
        rule: "layout.search-moves",
        detail: "Kasa: 330/320, burada 412/320 px",
      },
    ]);
  });
});

describe("runQa: a dialog that saved is not left open in the tab behind (3.27)", () => {
  test("it is a high finding of the task that left it; a page that goes away is none", async () => {
    const fake = new FakePage(
      {
        Bugün: { url: "app://x/#/", leftDialogs: "fail" },
        Ayşe: {
          url: "app://x/#/a",
          leftDialogs: [{ tab: "Müşteriler", title: "Yeni müşteri" }],
        },
      },
      "Bugün",
      ["Bugün", "Ayşe"]
    );
    const task = (name: string) => ({
      name,
      start: { menu: name },
      budget: { clicks: 9 },
      run: () => Promise.resolve(),
    });
    const report = await run(
      fake,
      { routes: MENU.slice(0, 1), tasks: [task("Bugün"), task("Ayşe")] },
      "desktop",
      ["tasks"]
    );
    expect(report.findings).toMatchObject([
      {
        screen: "Görev: Ayşe",
        rule: "nav.dialog-left",
        severity: "high",
        target: "Yeni müşteri",
        detail: '"Müşteriler" sekmesi',
      },
    ]);
    expect(report.tasks.map(({ passed }) => passed)).toEqual([true, false]);
  });
});
