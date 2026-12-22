import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { beforeEach, describe, expect, test } from "vitest";

import defineQa from "../lib/modules/define-qa";
import runQa from "../lib/modules/run-qa";
import type { QaDefinition, QaReport } from "../lib/types";
import { asPage, FakePage } from "./support/fake-page";

let out: string;
beforeEach(() => {
  out = mkdtempSync(join(tmpdir(), "qa-nav-"));
});

const run = (
  fake: FakePage,
  definition: Partial<QaDefinition> = {},
  surface: "desktop" | "web" = "desktop"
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
    { out, checks: ["tour"] }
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
    expect(QA_LAUNCH_ARGS).toEqual(["--lang=tr-TR"]);
  });
});
