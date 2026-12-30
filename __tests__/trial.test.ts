import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";

import defineQa from "../lib/modules/define-qa";
import hasButtonRun from "../lib/modules/has-button-run";
import leaveTo from "../lib/modules/leave-to";
import { qaFolder, removeQaFolders } from "../lib/modules/qa-folder";
import renderMarkdown from "../lib/modules/render-markdown";
import runQa from "../lib/modules/run-qa";
import scanText from "../lib/modules/scan-text";
import DEFAULT_ALLOW from "../lib/modules/default-allow";
import type {
  AppSpec,
  CheckGroup,
  CutList,
  QaPage,
  QaReport,
  RouteSpec,
} from "../lib/types";
import { asPage, FakePage } from "./support/fake-page";
import type { FakeScreen } from "./support/fake-page";

afterAll(removeQaFolders);

let out: string;
beforeEach(() => {
  out = qaFolder("qa-trial-");
});

const URLS = { url: "app://x/#/a" };

const run = (
  fake: FakePage,
  {
    app,
    routes,
    checks = ["tour"],
  }: {
    app?: Partial<AppSpec>;
    routes?: RouteSpec[];
    checks?: CheckGroup[];
  } = {}
): Promise<QaReport> =>
  runQa(
    asPage(fake),
    defineQa({
      app: { name: "Fake", surface: "desktop", ...app },
      viewports: [{ width: 1280, height: 800 }],
      themes: ["light"],
      ...(routes === undefined ? {} : { routes }),
    }),
    { out, checks }
  );

describe("rules on trial", () => {
  test("should report their findings apart, with no say in the result", async () => {
    const report = await run(
      new FakePage(
        {
          Kasa: {
            ...URLS,
            looks: [
              { rule: "contrast.text", target: 'p "Not"', detail: "2,6:1" },
            ],
          },
        },
        "Kasa",
        ["Kasa"]
      )
    );
    expect(report.exitCode).toBe(0);
    expect(report.findings).toEqual([]);
    expect(report.trial).toEqual([
      expect.objectContaining({
        screen: "Kasa",
        check: "contrast",
        rule: "contrast.text",
        viewport: "1280x800",
      }),
    ]);
    expect(renderMarkdown(report)).toContain(
      "## Denemedeki kurallar, sonucu değiştirmez (1)"
    );
    const earlier = { ...report };
    delete earlier.trial;
    expect(renderMarkdown(earlier)).not.toContain("Denemedeki");
  });
});

test("should name a column that leaves a held value unsaid", async () => {
  const report = await run(
    new FakePage({ Stok: { ...URLS, unsaid: ["Ürünler › Tür"] } }, "Stok", [
      "Stok",
    ])
  );
  expect(report.exitCode).toBe(0);
  expect(report.trial).toEqual([
    expect.objectContaining({
      screen: "Stok",
      check: "layout",
      rule: "layout.unsaid-cells",
      severity: "high",
      target: "Ürünler › Tür",
    }),
  ]);
});

describe("the menu of a narrow window", () => {
  /** A window that shows `narrow` of its menu under 1100 px, and `behind` once its button is pressed. */
  const menuPage = (narrow: string[], behind: string[] | null) => {
    const screens: Record<string, FakeScreen> = {
      Kasa: URLS,
      Ürünler: { url: "app://x/#/b" },
    };
    const wide = ["Kasa", "Ürünler"];
    const fake = new FakePage(screens, "Kasa", [...wide]);
    const show = (labels: string[]) => {
      fake.menu.splice(0, fake.menu.length, ...labels);
    };
    const page = asPage(fake);
    const { locator } = page;
    page.locator = (selector) =>
      selector.includes("Bölümleri aç")
        ? {
            ...locator(selector),
            count: async () => (behind === null ? 0 : 1),
            click: async () => show(behind ?? []),
          }
        : locator(selector);
    const setViewport = async (_: QaPage, { width }: { width: number }) =>
      show(width < 1100 ? narrow : wide);
    return { fake, setViewport };
  };

  test.each([
    ["on the screen", ["Kasa", "Ürünler"], null, []],
    ["behind its button", [], ["Kasa", "Ürünler"], []],
    ["not behind it either", [], ["Kasa"], ["Ürünler"]],
    ["without a button", ["Ürünler"], null, ["Kasa"]],
  ])("should look for each item: %s", async (_, narrow, behind, missing) => {
    const { fake, setViewport } = menuPage(narrow, behind);
    const report = await run(fake, { app: { setViewport } });
    expect(
      report.trial
        ?.filter(({ rule }) => rule === "menu.unreachable")
        .map(({ target }) => target)
    ).toEqual(missing);
  });

  test("should close the dialog the tour ended on first", async () => {
    const { fake, setViewport } = menuPage([], ["Kasa", "Ürünler"]);
    fake.screens["Tahsilat"] = { url: "app://x/#/a", escapeTo: "Kasa" };
    const page = asPage(fake);
    const { locator } = page;
    // Behind an open dialog the menu's button takes no click.
    page.locator = (selector) => {
      const found = locator(selector);
      return selector.includes("Bölümleri aç") && fake.current === "Tahsilat"
        ? {
            ...found,
            click: async () => {
              throw new Error("Timeout: a dialog intercepts the click");
            },
          }
        : found;
    };
    const report = await run(fake, {
      app: { setViewport },
      routes: [
        {
          name: "Tahsilat",
          open: async () => {
            fake.current = "Tahsilat";
          },
        },
      ],
    });
    expect(
      report.trial?.filter(({ rule }) => rule === "menu.unreachable")
    ).toEqual([]);
  });
});

describe("the lists check", () => {
  const cut: CutList = { channel: "party:list", shown: 2, total: 1204 };
  const lists = async (screen: Partial<FakeScreen>) => {
    const limitLists = vi.fn(async () => [cut]);
    const report = await run(
      new FakePage({ Müşteriler: { ...URLS, ...screen } }, "Müşteriler", [
        "Müşteriler",
      ]),
      {
        app: { limitLists },
        routes: [
          { name: "Müşteriler", open: { menu: "Müşteriler" } },
          { name: "Yok", open: { menu: "Yok" } },
        ],
        checks: ["lists"],
      }
    );
    expect(limitLists).toHaveBeenLastCalledWith(expect.anything(), null);
    return report.trial;
  };

  test("should find a list that does not say it is cut", async () => {
    expect(await lists({})).toEqual([
      expect.objectContaining({
        screen: "Müşteriler",
        rule: "list.cut",
        target: "party:list",
        detail: "1204 kayıttan 2 tanesi",
      }),
    ]);
  });

  test("should accept a count on the screen or a button that brings the rest", async () => {
    const unit = { where: "p", inShell: false };
    expect(
      await lists({
        inspection: {
          texts: [{ ...unit, text: "1.204 kayıttan ilk 2 tanesi" }],
        },
      })
    ).toEqual([]);
    expect(await lists({ controls: { "Daha fazla göster": "none" } })).toEqual(
      []
    );
    expect(
      await lists({
        inspection: { texts: [{ ...unit, text: "11.204,50 TL" }] },
      })
    ).toHaveLength(1);
  });

  test("should need the program's hook", async () => {
    await expect(
      run(new FakePage({ Kasa: URLS }, "Kasa", ["Kasa"]), { checks: ["lists"] })
    ).rejects.toThrow("app.limitLists");
  });
});

describe("a finding a route expects", () => {
  const page = (primaries: string[]) =>
    new FakePage({ Kasa: { ...URLS, inspection: { primaries } } }, "Kasa", [
      "Kasa",
    ]);
  const routes: RouteSpec[] = [
    { name: "Kasa", open: { menu: "Kasa" }, expect: ["primary.count"] },
  ];

  test("should be no finding while it is there, and one once it is gone", async () => {
    expect((await run(page(["Bir", "İki"]), { routes })).findings).toEqual([]);
    expect((await run(page([]), { routes })).findings).toEqual([
      expect.objectContaining({
        screen: "Kasa",
        rule: "tour.expected-missing",
        target: "primary.count",
      }),
    ]);
    // A run without the tour has not looked.
    expect((await run(page([]), { routes, checks: [] })).findings).toEqual([]);
  });

  test("should leave the same rule's finding on another screen", async () => {
    const two = { ...URLS, inspection: { primaries: ["Bir", "İki"] } };
    const { findings } = await run(
      new FakePage({ Kasa: two, Stok: two }, "Kasa", ["Kasa", "Stok"]),
      { routes: [...routes, { name: "Stok", open: { menu: "Stok" } }] }
    );
    expect(findings).toEqual([
      expect.objectContaining({ screen: "Stok", rule: "primary.count" }),
    ]);
  });
});

describe("leaveTo", () => {
  test.each([
    [0, 1],
    [1, 2],
  ])("should answer the question when it is asked (%i)", async (asked, all) => {
    const clicked: string[] = [];
    const page = {
      evaluate: vi.fn(async () => undefined),
      locator: (selector: string) => ({
        click: async () => void clicked.push(selector),
        count: async () => asked,
      }),
    } as unknown as QaPage;
    await leaveTo(page, "Kasa");
    expect(clicked).toHaveLength(all);
    expect(clicked[0]).toBe('role=link[name="Kasa"s] >> nth=0');
  });
});

describe("hasButtonRun", () => {
  test.each([
    ["test('QA', async () => { await runQa(page, qa, { out }); });", true],
    [
      "test('QA', async () => { await runQa(page, qa, { out, checks: ['tour'] }); });",
      false,
    ],
    ["test('QA', () => run('a', { checks: ['tour', 'buttons'] }));", true],
    [
      "test('QA of the read-only program', async () => { await runQa(page, qa, { out }); });",
      false,
    ],
  ])("should see whether the buttons are pressed: %s", (source, expected) => {
    expect(hasButtonRun(source)).toBe(expected);
  });
});

describe("words free in every program", () => {
  test.each([
    "120 mg/dL",
    "4 ng/mL",
    "30 pg/mL",
    "2 µIU/mL",
    "3 mIU/L",
    "120/80 mmHg",
    "Vitamin B12",
    "Kart (TL)",
    "Banka hesapları",
    "Banka hesabı ekle",
    "1. banka hesabı",
    "Hesap sahibi",
  ])("should let %s be", (text) => {
    expect(
      scanText([{ text, where: "p" }], {
        allow: [...DEFAULT_ALLOW],
      })
    ).toEqual([]);
  });
});
