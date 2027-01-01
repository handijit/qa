import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";

import { qaFolder, removeQaFolders } from "../lib/modules/qa-folder";
import { encodePng } from "../lib/helpers/png.helper";
import defineQa from "../lib/modules/define-qa";
import runQa from "../lib/modules/run-qa";
import type { CheckGroup, QaDefinition, QaReport } from "../lib/types";
import { asPage, FakePage, TINY } from "./support/fake-page";
import type { FakeScreen } from "./support/fake-page";

afterAll(removeQaFolders);

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

let out: string;
beforeEach(() => {
  out = qaFolder("qa-test-");
});

const run = (
  fake: FakePage,
  definition: Partial<QaDefinition> = {},
  checks?: CheckGroup[]
): Promise<QaReport> =>
  runQa(
    asPage(fake),
    defineQa({
      app: { name: "Fake", surface: "desktop" },
      viewports: [DESKTOP],
      themes: ["light"],
      discover: { links: false },
      ...definition,
    }),
    // The guided tours and the imports are asked for by the tests about them: a program without
    // them is a finding.
    {
      out,
      checks: checks ?? [
        "tour",
        "buttons",
        "tasks",
        ...(definition.tours === undefined ? [] : (["tours"] as const)),
      ],
    }
  );

const rules = (report: QaReport): string[] =>
  report.findings.map((finding) => `${finding.screen} | ${finding.rule}`);

describe("runQa: the tour", () => {
  test("should photograph every screen in every size and theme and write the report", async () => {
    const fake = new FakePage(
      {
        Bugün: { url: "app://x/#/bugun" },
        "İş emirleri": {
          url: "app://x/#/is",
          tabs: { Tümü: "İş emirleri / Tümü" },
        },
        "İş emirleri / Tümü": { url: "app://x/#/is?t=all" },
      },
      "Bugün",
      ["Bugün", "İş emirleri"]
    );
    const report = await run(fake, {
      routes: [
        { name: "Bugün", open: { menu: "Bugün" } },
        { name: "İş emirleri", open: { menu: "İş emirleri" }, tabs: ["Tümü"] },
      ],
      viewports: [DESKTOP, PHONE],
      themes: ["light", "dark"],
    });
    expect(report.screens.map(({ name }) => name)).toEqual([
      "Bugün",
      "İş emirleri",
      "İş emirleri › Tümü",
    ]);
    expect(report.screens[2]?.shots.map(({ file }) => file)).toEqual([
      "shots/is-emirleri-tumu__1280x800__light.png",
      "shots/is-emirleri-tumu__1280x800__dark.png",
      "shots/is-emirleri-tumu__390x844__light.png",
      "shots/is-emirleri-tumu__390x844__dark.png",
    ]);
    expect(fake.sizes.at(-1)).toEqual(DESKTOP);
    expect(fake.schemes.at(-1)).toBe("light");
    expect(report.exitCode).toBe(0);
    expect(
      JSON.parse(readFileSync(join(out, "report.json"), "utf8")).product
    ).toBe("Fake");
    expect(readFileSync(join(out, "report.md"), "utf8")).toContain(
      "# Fake: QA raporu"
    );
    expect(readFileSync(join(out, "index.html"), "utf8")).toContain(
      "İş emirleri › Tümü"
    );
    expect(fake.initScripts[0]).toMatch(/^\(\(/);
  });

  test("should say in the report which phases, screens and engine it tested", async () => {
    const engine = { name: "@handijitcom/engine-x", version: "1.0.4" };
    const testedHere = ["Bugün"];
    const routes = [{ name: "Bugün", open: { menu: "Bugün" } }];
    const page = () =>
      new FakePage({ Bugün: { url: "app://x/#/bugun" } }, "Bugün");
    expect(
      await run(page(), { routes, engine, testedHere }, ["tour"])
    ).toMatchObject({
      checks: ["tour"],
      declared: ["Bugün"],
      imports: [],
      engine,
      testedHere,
    });
    const plain = await run(page(), { routes }, ["tour"]);
    expect(plain).not.toHaveProperty("engine");
    expect(plain.testedHere).toEqual([]);
  });

  test("should leave no earlier report behind when it breaks off", async () => {
    const old = join(out, "report.json");
    writeFileSync(old, "{}");
    const fake = new FakePage({ Bugün: { url: "app://x/#/bugun" } }, "Bugün");
    fake.setViewportSize = () => Promise.reject(new Error("closed"));
    await expect(run(fake)).rejects.toThrow("closed");
    expect(existsSync(old)).toBe(false);
  });

  test("should move the pointer off the page before every shot, so no control is taken hovered", async () => {
    const fake = new FakePage(
      {
        Bugün: { url: "app://x/#/bugun" },
        "İş emirleri": {
          url: "app://x/#/is",
          tabs: { Tümü: "İş emirleri / Tümü" },
        },
        "İş emirleri / Tümü": { url: "app://x/#/is?t=all" },
      },
      "Bugün",
      ["Bugün", "İş emirleri"]
    );
    await run(
      fake,
      {
        routes: [
          { name: "Bugün", open: { menu: "Bugün" } },
          {
            name: "İş emirleri",
            open: { menu: "İş emirleri" },
            tabs: ["Tümü"],
          },
        ],
        viewports: [DESKTOP, PHONE],
        themes: ["light", "dark"],
      },
      ["tour"]
    );
    // The screens open by clicks on the menu and the tab, which leave the pointer over them.
    expect(fake.pointer).not.toBe("nowhere");
    expect(fake.pointerAtShots).toHaveLength(12);
    expect(new Set(fake.pointerAtShots)).toEqual(new Set(["-1,-1"]));
  });

  test("should read the layout again when the computer's cursor came over the page after the shot", async () => {
    const tight = {
      issues: [
        {
          rule: "layout.card-padding",
          target: 'label "Otomatik yedek al"',
          detail: "1 öğe; en yakını sol 14px < 18px",
        },
      ],
      edges: null,
    };
    const pointed = { ...tight, isPointed: true as const };
    const findingsOf = async (orders: (typeof pointed)[], order = {}) =>
      rules(
        await run(
          new FakePage(
            {
              Yedekleme: {
                url: "app://x/#/y",
                pointedOrders: orders,
                order: { issues: [], edges: null, ...order },
              },
            },
            "Yedekleme"
          ),
          { routes: [{ name: "Yedekleme", open: async () => undefined }] }
        )
      );
    expect(await findingsOf([pointed, pointed])).toEqual([]);
    // One that stands without the pointer, or under a hand that never leaves, is told.
    const told = ["Yedekleme | layout.card-padding"];
    expect(await findingsOf([pointed], tight)).toEqual(told);
    expect(await findingsOf(Array(40).fill(pointed))).toEqual(told);
  });

  test("should set the first size and theme before reading the menu of a narrow window", async () => {
    const fake = new FakePage(
      { Bugün: { url: "app://b" }, Stok: { url: "app://s" } },
      "Bugün",
      ["Bugün", "Stok"]
    );
    // The shell collapses its menu below 1025 px; the window starts narrower (a CI runner).
    const read = fake.inspection.bind(fake);
    fake.inspection = () => {
      const inspection = read();
      const width = fake.sizes.at(-1)?.width ?? 1024;
      return width > 1024 ? inspection : { ...inspection, menu: [] };
    };
    const report = await run(
      fake,
      {
        routes: [{ name: "Stok", open: { menu: "Stok" } }],
        themes: ["dark", "light"],
      },
      ["tour", "tasks"]
    );
    expect(rules(report)).toEqual([]);
    expect(fake.sizes[0]).toEqual(DESKTOP);
    expect(fake.schemes[0]).toBe("dark");
    expect(report.screens.map(({ name }) => name)).toEqual(["Stok"]);
  });

  test("should apply the layout, menu, bottom-bar, primary and text rules", async () => {
    const fake = new FakePage(
      {
        Raporlar: {
          url: "app://x/#/r",
          inspection: {
            layout: [
              {
                rule: "overflow.page",
                target: "div",
                detail: "2000px / 1280px",
              },
              {
                rule: "layout.document-scroll",
                target: "input",
                detail: "+400px aşağı, +0px yana",
              },
            ],
            primaries: ["button a", "button b"],
            texts: [
              { text: "Hesaplar", where: "a", inShell: true },
              { text: "1234 TL", where: "td", inShell: false },
            ],
            menu: [
              "A",
              "B",
              "C",
              "D",
              "E",
              "F",
              "G",
              "H",
              "I",
              "Ayarlar",
              "yardım",
              "",
            ].map((label, index) => ({
              label,
              index,
            })),
            bottomBar: ["A", "B", "C", "D", "E", "Daha fazla"].map(
              (label, index) => ({ label, index })
            ),
          },
        },
      },
      "Raporlar"
    );
    const report = await run(fake, {
      routes: [{ name: "Raporlar", open: async () => undefined }],
      viewports: [DESKTOP, PHONE],
    });
    expect(rules(report)).toEqual([
      "Raporlar | layout.document-scroll",
      "Raporlar | primary.count",
      "Kabuk | text.forbidden",
      "Kabuk | menu.bottom-bar",
      "Raporlar | overflow.page",
      "Raporlar | format.money",
    ]);
    expect(report.findings[0]?.check).toBe("layout");
    // No menu limit (TASARIM §2): ten work items are no finding.
    expect(
      report.findings.some((finding) => finding.rule === "menu.count")
    ).toBe(false);
    expect(
      report.findings.find((finding) => finding.rule === "menu.bottom-bar")
        ?.viewport
    ).toBe("390x844");
  });

  // The order rules of TASARIM §6.
  test("should record bare content, touching blocks, a single tab and a cut placeholder", async () => {
    const order = {
      issues: [
        { rule: "layout.bare-content", target: 'p "Müşteri"', detail: "6 öğe" },
        {
          rule: "layout.touching-blocks",
          target: "button ↔ div",
          detail: "0px < 15px",
        },
        {
          rule: "layout.single-tab",
          target: 'button[role=tab] "Özet"',
          detail: "1 sekme",
        },
        {
          rule: "layout.clipped-placeholder",
          target: "input",
          detail: "259px > 152px",
        },
        {
          rule: "link.reference-text",
          target: 'div "Müşteri Ahmet"',
          detail: "müşteri",
        },
      ],
      edges: null,
    };
    const fake = new FakePage(
      { Fatura: { url: "app://x/#/f", order } },
      "Fatura"
    );
    const report = await run(fake, {
      routes: [{ name: "Fatura", open: async () => undefined }],
      themes: ["light", "dark"],
    });
    expect(rules(report)).toEqual([
      "Fatura | link.reference-text",
      "Fatura | layout.bare-content",
      "Fatura | layout.touching-blocks",
      "Fatura | layout.single-tab",
      "Fatura | layout.clipped-placeholder",
    ]);
    expect(report.findings.map((finding) => finding.check)).toEqual([
      "link",
      "layout",
      "layout",
      "layout",
      "layout",
    ]);
    expect(report.findings[0]?.severity).toBe("high");
    expect(report.findings[1]).toMatchObject({
      check: "layout",
      severity: "medium",
      viewport: "1280x800",
      theme: "light",
      alsoIn: ["1280x800/dark"],
      detail: "6 öğe",
    });
  });

  test.each([
    [true, ["Ürünler | layout.closed-cells"]],
    [false, []],
  ])(
    "should name a hand-typed column that says nothing with rules.cells %s",
    async (cells, expected) => {
      const fake = new FakePage(
        { Ürünler: { url: "app://x/#/u", cells: ["Ürünler › Fiyat"] } },
        "Ürünler"
      );
      const report = await run(fake, {
        rules: { cells },
        routes: [{ name: "Ürünler", open: async () => undefined }],
      });
      expect(rules(report)).toEqual(expected);
      expect(report.findings.map(({ target }) => target)).toEqual(
        expected.map(() => "Ürünler › Fiyat")
      );
    }
  );

  test("should record what is drawn over something else as a serious finding", async () => {
    const fake = new FakePage(
      {
        "Gün sonu": {
          url: "app://x/#/g",
          overlaps: [
            {
              rule: "layout.overlap",
              target: 'button "Adisyonları aç" ↔ label "Sayılan tutar"',
              detail: "1 çift; en büyüğü 5x8px",
            },
          ],
        },
      },
      "Gün sonu"
    );
    const report = await run(fake, {
      routes: [{ name: "Gün sonu", open: async () => undefined }],
    });
    expect(rules(report)).toEqual(["Gün sonu | layout.overlap"]);
    expect(report.findings[0]).toMatchObject({
      check: "layout",
      severity: "high",
      message:
        "Yazı ya da düğme başka bir ögenin üstüne biniyor: ikisi de okunmuyor ya da tıklanmıyor",
    });
  });

  test("should find print only behind a menu, and leave a screen whose print is in sight", async () => {
    const fake = new FakePage(
      {
        "İş emri": {
          url: "app://x/#/w",
          menus: { items: [["Kopyala"], ["İş emri yazdır", "Sil"]], fail: 0 },
        },
        Fatura: {
          url: "app://x/#/f",
          menus: { items: [["Yazdır"]], print: true },
        },
        Liste: {
          url: "app://x/#/l",
          menus: { items: [["Silinenleri göster"]] },
        },
      },
      "İş emri"
    );
    const report = await run(fake, {
      routes: ["İş emri", "Fatura", "Liste"].map((name) => ({
        name,
        open: async () => {
          fake.current = name;
        },
      })),
    });
    expect(rules(report)).toEqual(["İş emri | layout.hidden-print"]);
    expect(report.findings[0]).toMatchObject({
      severity: "high",
      target: "İş emri yazdır",
      message: '"İş emri yazdır" yalnız menüde: görünür bir Yazdır düğmesi yok',
    });
    expect(fake.openMenu).toBe(-1);
  });

  test("should find a page narrower than most screens at that size", async () => {
    const wide = { issues: [], edges: { left: 290, right: 1250 } };
    const fake = new FakePage(
      {
        Bugün: { url: "app://x/#/b", order: wide },
        Liste: { url: "app://x/#/l", order: wide },
        Sihirbaz: {
          url: "app://x/#/s",
          order: { issues: [], edges: { left: 360, right: 1180 } },
        },
        Yakın: {
          url: "app://x/#/y",
          order: { issues: [], edges: { left: 291, right: 1252 } },
        },
      },
      "Bugün"
    );
    const report = await run(fake, {
      routes: ["Bugün", "Liste", "Sihirbaz", "Yakın"].map((name) => ({
        name,
        open: async () => {
          fake.current = name;
        },
      })),
    });
    expect(rules(report)).toEqual(["Sihirbaz | layout.content-width"]);
    expect(report.findings[0]).toMatchObject({
      viewport: "1280x800",
      detail: "360..1180 px; çoğu ekran 290..1250 px",
    });
  });

  test("should find a page whose title is not as large as on most screens", async () => {
    const page = (title?: number) => ({
      url: `app://x/#/${title ?? "none"}`,
      order: {
        issues: [],
        edges: { left: 290, right: 1250, ...(title ? { title } : {}) },
      },
    });
    const fake = new FakePage(
      {
        Kasa: page(20),
        Stok: page(24),
        Personel: page(24),
        Ayarlar: page(),
      },
      "Kasa"
    );
    const report = await run(fake, {
      routes: ["Kasa", "Stok", "Personel", "Ayarlar"].map((name) => ({
        name,
        open: async () => {
          fake.current = name;
        },
      })),
    });
    expect(rules(report)).toEqual(["Kasa | layout.title-size"]);
    expect(report.findings[0]).toMatchObject({
      severity: "medium",
      detail: "20px; çoğu ekran 24px",
    });
  });

  test("should record a screen that cannot be opened, and the errors it raised", async () => {
    const fake = new FakePage({ Bugün: { url: "app://x/#/" } }, "Bugün", [
      "Bugün",
    ]);
    const report = await run(fake, {
      routes: [
        {
          name: "Kayıp",
          open: async () => {
            fake.emit("pageerror", new Error("boom\nstack"));
            throw new Error("not here\nmore");
          },
        },
        { name: "Yok", open: { menu: "Yok" } },
        { name: "Sekme", open: { menu: "Bugün" }, tabs: ["Özet"] },
      ],
    });
    expect(
      report.findings.map(({ screen, message }) => `${screen}: ${message}`)
    ).toEqual([
      "Kayıp: Ekran açılamadı: not here",
      "Kayıp: Yakalanmamış hata: boom",
      'Yok: Ekran açılamadı: Menüde "Yok" yok (görünenler: "Bugün")',
      'Sekme › Özet: Ekran açılamadı: Sekmelerde "Özet" yok (görünenler: hiçbiri)',
    ]);
    expect(report.screens.map(({ name }) => name)).toEqual(["Sekme"]);
  });

  test("should open a counted tab by its label, exact first, never a longer label", async () => {
    const fake = new FakePage(
      {
        Siparişler: {
          url: "app://s",
          tabs: {
            "Yeni müşteri": "Yanlış",
            "Yeni 3": "Yeni sekmesi",
            "Hazırlanıyor (12)": "Hazırlanıyor sekmesi",
            Tümü: "Tümü sekmesi",
            "Tümü 40": "Yanlış",
          },
        },
        "Yeni sekmesi": { url: "app://s/yeni" },
        "Hazırlanıyor sekmesi": { url: "app://s/haz" },
        "Tümü sekmesi": { url: "app://s/tumu" },
        Yanlış: { url: "app://s/yanlis" },
      },
      "Siparişler",
      ["Siparişler"]
    );
    const report = await run(
      fake,
      {
        routes: [
          {
            name: "Siparişler",
            open: { menu: "Siparişler" },
            tabs: ["yeni", "Hazırlanıyor", "Tümü", "Yeni müş", "Hazır"],
          },
        ],
      },
      ["tour"]
    );
    expect(fake.clicked.filter((label) => label !== "Siparişler")).toEqual([
      "Yeni 3",
      "Hazırlanıyor (12)",
      "Tümü",
    ]);
    expect(rules(report)).toEqual([
      "Siparişler › Yeni müş | tour.unreachable",
      "Siparişler › Hazır | tour.unreachable",
    ]);
  });

  test("should open screens by URL against app.url, and dialogs by their function", async () => {
    const fake = new FakePage(
      {
        Liste: { url: "http://h/liste" },
        Diyalog: { url: "http://h/liste", escapeTo: "Liste" },
      },
      "Liste"
    );
    const report = await run(fake, {
      app: { name: "Fake", surface: "web", url: "http://h/" },
      routes: [
        {
          name: "Liste",
          open: "liste",
          dialogs: [
            {
              name: "Yeni",
              open: async () => {
                fake.current = "Diyalog";
              },
            },
          ],
        },
      ],
    });
    expect(report.screens.map(({ name }) => name)).toEqual([
      "Liste",
      "Liste › Yeni",
    ]);
    expect(fake.pressed).toEqual(["Escape"]);
  });

  test("should give up closing a dialog that will not close", async () => {
    const fake = new FakePage(
      { Takılı: { url: "app://t", escapeTo: "Takılı" } },
      "Takılı"
    );
    await run(
      fake,
      { routes: [{ name: "Takılı", open: async () => undefined }] },
      ["tour"]
    );
    // Four times by the tour, and four by the look at the narrow window's menu.
    expect(fake.pressed).toEqual(Array(8).fill("Escape"));
  });

  test("should tour the menu's items when no routes are given, then the links found", async () => {
    const fake = new FakePage(
      {
        Bugün: {
          url: "app://x/#/bugun",
          inspection: {
            links: [
              "app://x/#/bugun",
              "app://x/#/gizli",
              "app://x/#/a",
              "app://x/#/b",
            ],
          },
        },
        Stok: {
          url: "app://x/#/stok",
          inspection: { links: ["app://x/#/gizli"] },
        },
        Gizli: {
          url: "app://x/#/gizli",
          inspection: { links: ["app://x/#/derin"] },
        },
        A: { url: "app://x/#/a" },
        Derin: { url: "app://x/#/derin" },
      },
      "Bugün",
      ["Bugün", "Stok", "Stok", ""]
    );
    const report = await run(fake, { discover: { links: true, max: 4 } }, [
      "tour",
    ]);
    expect(report.screens.map(({ name }) => name)).toEqual([
      "Bugün",
      "Stok",
      "/#/gizli",
      "/#/a",
      "/#/derin",
    ]);
    expect(rules(report)).toEqual(["/#/b | tour.unreachable"]);
  });

  test("should add the menu's other items to the declared routes when asked", async () => {
    const fake = new FakePage(
      { Bugün: { url: "app://b" }, Stok: { url: "app://s" } },
      "Bugün",
      ["Bugün", "Stok"]
    );
    const report = await run(
      fake,
      {
        routes: [{ name: "Bugün", open: { menu: "Bugün" } }],
        discover: { menu: true, links: false },
      },
      ["tour"]
    );
    expect(report.screens.map(({ name }) => name)).toEqual(["Bugün", "Stok"]);
  });

  test("should tour the start page when there is nothing else", async () => {
    const fake = new FakePage({ Tek: { url: "app://x/tek" } }, "Tek");
    const report = await run(fake);
    expect(report.screens.map(({ name }) => name)).toEqual(["Başlangıç"]);
  });

  test("should name the shots of two screens with one slug apart", async () => {
    const fake = new FakePage({ Ana: { url: "app://a" } }, "Ana");
    const report = await run(fake, {
      routes: [
        { name: "İş", open: async () => undefined },
        { name: "is", open: async () => undefined },
      ],
    });
    expect(report.screens.map(({ shots }) => shots[0]?.file)).toEqual([
      "shots/is__1280x800__light.png",
      "shots/is-2__1280x800__light.png",
    ]);
  });

  test("should compare the shots with a baseline", async () => {
    const baseline = qaFolder("qa-base-");
    writeFileSync(join(baseline, "ayni__1280x800__light.png"), TINY);
    writeFileSync(
      join(baseline, "farkli__1280x800__light.png"),
      encodePng({ width: 2, height: 1, data: new Uint8Array(8).fill(0) })
    );
    writeFileSync(
      join(baseline, "boy__1280x800__light.png"),
      encodePng({ width: 1, height: 1, data: new Uint8Array(4) })
    );
    const fake = new FakePage({ Ana: { url: "app://a" } }, "Ana");
    const open = async (): Promise<void> => undefined;
    const report = await run(fake, {
      routes: ["Aynı", "Farklı", "Boy", "Yeni"].map((name) => ({ name, open })),
      diff: { baseline },
    });
    expect(rules(report)).toEqual(["Farklı | diff.pixels", "Boy | diff.size"]);
    expect(report.findings[0]?.message).toBe(
      "Temel görüntüden %100.00 piksel farklı"
    );
    expect(report.screens[1]?.shots[0]?.diff).toBe(
      "diffs/farkli__1280x800__light.png"
    );
    expect(
      readFileSync(join(out, "diffs/farkli__1280x800__light.png"))
        .subarray(1, 4)
        .toString()
    ).toBe("PNG");
  });

  test("should leave no image of an earlier run's screen that is gone", async () => {
    mkdirSync(join(out, "shots"));
    mkdirSync(join(out, "diffs"));
    writeFileSync(join(out, "shots/eski__1280x800__light.png"), TINY);
    writeFileSync(join(out, "diffs/eski__1280x800__light.png"), TINY);
    const fake = new FakePage({ Ana: { url: "app://a" } }, "Ana");
    const open = async (): Promise<void> => undefined;
    await run(fake, { routes: [{ name: "Yeni", open }] });
    expect(readdirSync(join(out, "shots"))).toEqual([
      "yeni__1280x800__light.png",
    ]);
    expect(existsSync(join(out, "diffs"))).toBe(false);
  });
});

describe("runQa: the every-button sentinel", () => {
  test("should record dead, failing and erroring controls, and new technical texts", async () => {
    const fake = new FakePage(
      {
        Bugün: {
          url: "app://x/#/bugun",
          controls: {
            Bugün: "none",
            Yenile: "none",
            Kaydet: "mutate",
            Aç: "popup",
            Git: { go: "Diğer" },
            Bozuk: "throw",
            Hata: { error: "kaboom" },
            Konsol: { console: "500" },
            Ham: { text: "Kalan: undefined" },
            Eski: { text: "Kalan: undefined" },
            Çıkış: "close",
            Atla: "none",
          },
          shell: ["Bugün"],
        },
        Diğer: {
          url: "app://x/#/diger",
          controls: { Bugün: "none" },
          shell: ["Bugün"],
        },
      },
      "Bugün",
      ["Bugün", "Diğer"]
    );
    const report = await run(
      fake,
      {
        routes: [
          { name: "Bugün", open: { menu: "Bugün" } },
          { name: "Diğer", open: { menu: "Diğer" } },
        ],
        buttons: { skip: ["atla", /^Çık/u] },
      },
      ["buttons"]
    );
    expect(report.screens).toEqual([]);
    expect(
      report.findings.map(({ rule, target }) => `${rule} ${target ?? ""}`)
    ).toEqual([
      "button.no-effect Bugün",
      "button.no-effect Yenile",
      "button.failed Bozuk",
      'error.page "Hata" tıklanınca',
      'error.console "Konsol" tıklanınca',
      'text.raw-value "Ham" tıklanınca',
    ]);
    // A shell control is clicked on its first screen only; skipped labels never.
    expect(
      fake.clicked.filter((label) => label === "Bugün").length
    ).toBeGreaterThan(0);
    expect(fake.clicked).not.toContain("Atla");
    expect(fake.clicked).not.toContain("Çıkış");
  });

  test("should check that a navigating control lands on the screen it names", async () => {
    const fake = new FakePage(
      {
        Bugün: {
          url: "app://x/#/bugun",
          controls: {
            "Anahtar gir": { go: "Ayarlar" },
            Lisans: { go: "Lisans" },
            "Bekleyen 3": { go: "Bekleyenler" },
            "Stoka geç": { go: "Stok vurgulu" },
            "Kasaya geç": { go: "Stok vurgulu" },
            "Yeni müşteri kaydedin": { go: "Lisans" },
          },
          tourCards: ["Yeni müşteri kaydedin"],
        },
        Ayarlar: { url: "app://x/#/ayarlar" },
        Lisans: { url: "app://x/#/lisans", heading: "" },
        Bekleyenler: { url: "app://x/#/bekleyen", heading: "Bekleyen işler" },
        // Only the menu's highlight moves; the address and heading stay.
        "Stok vurgulu": {
          url: "app://x/#/bugun",
          heading: "Bugün",
          inspection: { activeNav: "Stok" },
        },
      },
      "Bugün"
    );
    const report = await run(
      fake,
      {
        routes: [
          { name: "Bugün", open: async () => void (fake.current = "Bugün") },
        ],
        targets: { "Anahtar gir": "Lisans" },
        buttons: { shell: "none" },
      },
      ["buttons"]
    );
    expect(
      report.findings.map(
        ({ rule, target, message }) => `${rule} ${target ?? ""}: ${message}`
      )
    ).toEqual([
      'button.wrong-target Anahtar gir: Gittiği ekran "Lisans" değil',
      'button.wrong-target Lisans: Gittiği ekran "Lisans" değil',
      'button.wrong-target Kasaya geç: Gittiği ekran "Kasaya geç" değil',
    ]);
  });

  test("should know a record by the crumb's name, and still catch a link to another one (3.20.2)", async () => {
    const order = (number: string) => ({
      url: `app://x/#/is-emri/${number}`,
      heading: "34 ABC 123 · Renault Clio",
      inspection: { activeNav: "İş emirleri", marked: ["İş emirleri", number] },
    });
    const fake = new FakePage(
      {
        Bugün: {
          url: "app://x/#/bugun",
          controls: {
            IE000038: { go: "Doğru" },
            IE000039: { go: "Yanlış" },
          },
        },
        Doğru: order("IE000038"),
        Yanlış: order("IE000040"),
      },
      "Bugün"
    );
    const report = await run(
      fake,
      {
        routes: [
          { name: "Bugün", open: async () => void (fake.current = "Bugün") },
        ],
        buttons: { shell: "none" },
      },
      ["buttons"]
    );
    expect(
      report.findings.map(({ rule, target }) => `${rule} ${target ?? ""}`)
    ).toEqual(["button.wrong-target IE000039"]);
  });

  test("should accept a section marked current or a selected tab, and read a tile's name", async () => {
    const fake = new FakePage(
      {
        Bugün: {
          url: "app://x/#/bugun",
          controls: {
            "Anahtar gir": { go: "Ayarlar › Lisans" },
            "Destek al": { go: "Ayarlar › Firma" },
            "Açık 0 Listeyi gör →": { go: "Kayıtlar › Açık" },
            "Kapalı 4 Listeyi gör →": { go: "Kayıtlar › Açık" },
            Tümü: { go: "Tümü" },
            Aç: { go: "Kayıt" },
            Düzenle: { go: "Bugün düzenle" },
            Onayla: { go: "Kayıt" },
            // Closing a tab shows the one beside it.
            "Bugün sekmesini kapat": { go: "Kayıt" },
          },
          tabCloses: ["Bugün sekmesini kapat"],
        },
        Kayıt: {
          url: "app://x/#/kayit/7",
          heading: "34 ABC 123 · Ahmet Yılmaz",
        },
        // Another address, the same heading: the click opened nothing.
        "Bugün düzenle": { url: "app://x/#/bugun?d=1", heading: "Bugün" },
        "Ayarlar › Lisans": {
          url: "app://x/#/ayarlar/lisans",
          heading: "Ayarlar",
          inspection: { activeNav: "Ayarlar", marked: ["Ayarlar", "Lisans"] },
        },
        "Ayarlar › Firma": {
          url: "app://x/#/ayarlar",
          heading: "Ayarlar",
          inspection: { activeNav: "Ayarlar", marked: ["Ayarlar", "Firma"] },
        },
        "Kayıtlar › Açık": {
          url: "app://x/#/kayitlar/acik",
          heading: "Kayıtlar",
          inspection: { marked: ["Açık 0"] },
        },
        Tümü: { url: "app://x/#/tumu", heading: "Tümü" },
      },
      "Bugün"
    );
    const report = await run(
      fake,
      {
        routes: [
          { name: "Bugün", open: async () => void (fake.current = "Bugün") },
        ],
        targets: { "Anahtar gir": "Lisans" },
        genericVerbs: ["Aç", "Düzenle"],
        buttons: { shell: "none" },
      },
      ["buttons"]
    );
    expect(
      report.findings.map(
        ({ rule, target, message }) => `${rule} ${target ?? ""}: ${message}`
      )
    ).toEqual([
      'button.wrong-target Destek al: Gittiği ekran "Destek al" değil',
      'button.wrong-target Kapalı 4 Listeyi gör →: Gittiği ekran "Kapalı 4 Listeyi gör →" değil',
      "button.wrong-target Düzenle: Açılan bir ekran yok: başlık değişmedi",
      'button.wrong-target Onayla: Gittiği ekran "Onayla" değil',
    ]);
  });

  test("should put every toggle back, and say when one will not go back", async () => {
    const toggles = {
      "Lastik oteli": { state: "true" as const },
      A4: { state: "true" as const, group: "kağıt" },
      A5: { state: "false" as const, group: "kağıt" },
      Tek: { state: "false" as const, group: "yalnız" },
      "Tek yön": { state: "false" as const, oneWay: true },
      Kaybolan: { state: "false" as const, vanish: true },
      Kırık: { state: "true" as const, failBack: true },
      // At the same address, as an Electron program's pages are.
      "Salı 22 Aralık": { state: "false" as const, go: "Günün listesi" },
    };
    const fake = new FakePage(
      {
        Ayarlar: { url: "app://a", toggles },
        "Günün listesi": { url: "app://a", heading: "Günün listesi" },
      },
      "Ayarlar",
      ["Ayarlar"]
    );
    const report = await run(
      fake,
      {
        routes: [{ name: "Ayarlar", open: { menu: "Ayarlar" } }],
        buttons: { shell: "none" },
      },
      ["buttons"]
    );
    expect(
      report.findings.map(({ rule, target }) => `${rule} ${target ?? ""}`)
    ).toEqual([
      "button.not-restored Tek yön",
      "button.not-restored Kaybolan",
      "button.not-restored Kırık",
    ]);
    expect(toggles["Lastik oteli"].state).toBe("true");
    expect(toggles.A4.state).toBe("true");
    expect(toggles.A5.state).toBe("false");
    expect(fake.clicked.filter((label) => label === "A4")).toHaveLength(1);
    expect(fake.clicked).not.toContain("Tek");
  });

  // 3.20: a calendar keeps its heading as a day of the month opens the day, and keeps the view.
  test("should take a day of the month for another view, and leave a view chosen meanwhile", async () => {
    const month = {
      Ay: { state: "true" as "false" | "true", group: "görünüm" },
      Gün: { state: "false" as "false" | "true", group: "görünüm" },
      "Salı 1 Aralık": { state: "false" as const, go: "Gün görünümü" },
    };
    const fake = new FakePage(
      {
        Takvim: { url: "app://a", heading: "Takvim", toggles: month },
        "Gün görünümü": {
          url: "app://a",
          heading: "Takvim",
          toggles: {
            Ay: { state: "false", group: "görünüm" },
            Gün: { state: "true", group: "görünüm" },
          },
        },
      },
      "Takvim"
    );
    const press = async (open: () => void) => {
      const report = await run(
        fake,
        {
          routes: [
            {
              name: "Takvim",
              open: async () => {
                fake.current = "Takvim";
                open();
              },
            },
          ],
          buttons: { shell: "none" },
        },
        ["buttons"]
      );
      expect(rules(report)).toEqual([]);
    };
    await press(() => undefined);
    expect(fake.clicked).toEqual(["Gün", "Ay", "Salı 1 Aralık"]);
    fake.clicked.length = 0;
    // Another press left the program on the day: there is nothing left to choose.
    fake.screens["Takvim"] = {
      url: "app://a",
      heading: "Takvim",
      controls: { Bugün: "mutate" },
      toggles: { Ay: month.Ay, Gün: month.Gün },
    };
    await press(() => {
      const isDay = fake.clicked.includes("Bugün");
      month.Ay.state = isDay ? "false" : "true";
      month.Gün.state = isDay ? "true" : "false";
    });
    expect(fake.clicked).toEqual(["Bugün"]);
  });

  test("should stop when a click closes the page", async () => {
    const fake = new FakePage(
      {
        A: { url: "app://a", controls: { Kapat: "close", Sonra: "mutate" } },
        B: { url: "app://b", controls: { Hiç: "none" } },
      },
      "A",
      ["A", "B"]
    );
    const report = await run(
      fake,
      {
        routes: [
          { name: "A", open: { menu: "A" } },
          { name: "B", open: { menu: "B" } },
        ],
        buttons: { skip: [], shell: "none" },
      },
      ["buttons"]
    );
    expect(rules(report)).toEqual(["A | error.crash"]);
    expect(report.findings[0]?.message).toBe(
      "Sayfa kapandı: Target page, context or browser has been closed"
    );
    expect(fake.clicked).not.toContain("Hiç");
  });

  test("should take a go-verb's place by its noun: Müşteriye git lands on Müşteriler", async () => {
    const fake = new FakePage(
      {
        Sipariş: {
          url: "app://x/#/siparis/1",
          controls: {
            "Müşteriye git": { go: "Müşteri" },
            "Siparişe dön": { go: "Müşteri" },
          },
        },
        Müşteri: {
          url: "app://x/#/musteri/7",
          heading: "Ahmet Kara",
          inspection: { activeNav: "Müşteriler" },
        },
      },
      "Sipariş"
    );
    const report = await run(
      fake,
      {
        routes: [
          {
            name: "Sipariş",
            open: async () => {
              fake.current = "Sipariş";
            },
          },
        ],
      },
      ["buttons"]
    );
    expect(rules(report)).toEqual(["Sipariş | button.wrong-target"]);
    expect(report.findings[0]?.target).toBe("Siparişe dön");
  });

  // TASARIM §9 "Bakiye borç mu?": borçlu / alacaklı, never a bare Bakiye or a sign.
  test("should find a bare Bakiye and a negative amount, except on the screens kept for a till", async () => {
    const texts = (...values: string[]) => ({
      inspection: {
        texts: values.map((text) => ({ text, where: "td", inShell: false })),
      },
    });
    const fake = new FakePage(
      {
        Müşteri: {
          url: "app://x/#/m",
          ...texts(
            "Bakiye",
            "−1.200,00 TL",
            "1.200,00 TL borçlu",
            "Kalan borç"
          ),
        },
        "Kasa › Hareketler": {
          url: "app://x/#/k",
          ...texts("Bakiye:", "-50,00 TL"),
        },
        Banka: { url: "app://x/#/b", ...texts("Bakiye") },
      },
      "Müşteri"
    );
    const report = await run(fake, {
      routes: ["Müşteri", "Kasa › Hareketler", "Banka"].map((name) => ({
        name,
        open: async () => {
          fake.current = name;
        },
      })),
      rules: { balanceExempt: ["Kasa", /^Banka$/u] },
    });
    expect(rules(report)).toEqual([
      "Müşteri | text.balance-label",
      "Müşteri | format.negative-money",
    ]);
    expect(report.findings.map((finding) => finding.severity)).toEqual([
      "high",
      "high",
    ]);
    const plain = await run(
      new FakePage(
        { Banka: { url: "app://x/#/b", ...texts("Bakiye") } },
        "Banka"
      ),
      { routes: [{ name: "Banka", open: async () => undefined }] }
    );
    expect(rules(plain)).toEqual(["Banka | text.balance-label"]);
  });

  test("should let a statement write its running balance and its collections", async () => {
    const texts = ["Bakiye", "−1.200,00 TL"].map((text) => ({
      text,
      where: "td",
      inShell: false,
      isStatement: true as const,
    }));
    const report = await run(
      new FakePage(
        { Müşteri: { url: "app://x/#/m", inspection: { texts } } },
        "Müşteri"
      ),
      { routes: [{ name: "Müşteri", open: async () => undefined }] }
    );
    expect(rules(report)).toEqual([]);
  });

  test("should let the money left of a day be below zero, and no other amount beside it", async () => {
    const unit = (text: string) => ({ text, where: "td", inShell: false });
    const texts = [
      { ...unit("-1.000,00 TL"), isNet: true as const },
      unit("-250,00 TL"),
    ];
    const report = await run(
      new FakePage(
        { Rapor: { url: "app://x/#/r", inspection: { texts } } },
        "Rapor"
      ),
      { routes: [{ name: "Rapor", open: async () => undefined }] }
    );
    expect(report.findings.map(({ message }) => message)).toEqual([
      expect.stringContaining("-250,00 TL"),
    ]);
  });

  test("should count a native box from main as a click's effect (Excel'e aktar)", async () => {
    const fake = new FakePage(
      {
        Hesap: {
          url: "app://x/#/h",
          controls: { "Excel'e aktar": "none", Boş: "none" },
        },
      },
      "Hesap"
    );
    const report = await run(
      fake,
      {
        app: {
          name: "Fake",
          surface: "desktop",
          nativeEffects: async () =>
            fake.clicked.filter((label) => label === "Excel'e aktar").length,
        },
        routes: [{ name: "Hesap", open: async () => undefined }],
      },
      ["buttons"]
    );
    expect(rules(report)).toEqual(["Hesap | button.no-effect"]);
    expect(report.findings[0]?.target).toBe("Boş");
  });

  // 3.4 (TASARIM §11 "Rehber turları"): every tour run to its end; a missing step is a finding.
  test("should run every guided tour and report a missing step, an empty, a broken and an endless one", async () => {
    const fake = new FakePage(
      {
        Yardım: {
          url: "app://x/#/help",
          tours: {
            general: {
              title: "Programı tanıyın",
              steps: [
                { id: "menu" },
                { id: "orders", missing: ["stock"] },
                { id: "end" },
              ],
            },
            clean: { title: "Sipariş aç", steps: [{ id: "one" }] },
            empty: { title: "Boş", steps: [] },
            broken: { title: "Bozuk", steps: [{ id: "x" }], isBroken: true },
            endless: {
              title: "Sonsuz",
              steps: [{ id: "loop" }],
              isEndless: true,
            },
          },
        },
      },
      "Yardım"
    );
    const report = await run(
      fake,
      {
        routes: [],
        tours: {
          open: async () => {
            fake.current = "Yardım";
          },
        },
      },
      ["tours"]
    );
    expect(rules(report)).toEqual([
      "Rehber turu › Programı tanıyın | tour.step-missing",
      "Rehber turu › Boş | tour.empty",
      "Rehber turu › Bozuk | tour.failed",
      "Rehber turu › Sonsuz | tour.endless",
    ]);
    expect(report.findings[0]?.target).toBe("stock");
    // The empty one and the endless one are waited for before they are found to be so.
  }, 20_000);

  // 3.12.2: ui waits for the last step's screen with the card before it still up; pressed again too
  // early, the tour closed and the missing step was never read.
  test("should wait for a step's screen and report the last step when it never comes", async () => {
    const fake = new FakePage(
      {
        Yardım: {
          url: "app://x/#/help",
          tours: {
            late: {
              title: "Tahsil edin",
              steps: [{ id: "list" }],
              lastMissing: { id: "button", readings: 3 },
            },
          },
        },
      },
      "Yardım"
    );
    const report = await run(
      fake,
      {
        routes: [],
        tours: {
          open: async () => {
            fake.current = "Yardım";
          },
        },
      },
      ["tours"]
    );
    expect(rules(report)).toEqual([
      "Rehber turu › Tahsil edin | tour.step-missing",
    ]);
    expect(report.findings[0]?.target).toBe("button");
  });

  // 3.21: the owner's try found menus whose tour left out Personel, Raporlar, Ayarlar or Yardım.
  test.each([
    ["desktop", ["Personel", "Yardım"]],
    ["web", []],
  ] as const)(
    "should report what the general tour leaves out of the menu (%s)",
    async (surface, left) => {
      const fake = new FakePage(
        {
          Yardım: {
            url: "app://x/#/help",
            menuItems: ["Bugün", "Personel", "Ayarlar", "Yardım"],
            tours: {
              general: {
                title: "Programı tanıyın",
                steps: [
                  { id: "welcome" },
                  { id: "today", menuItem: "Bugün" },
                  { id: "settings", menuItem: "Ayarlar" },
                ],
              },
              // Only the general tour walks the menu.
              task: { title: "Sipariş aç", steps: [{ id: "one" }] },
            },
          },
        },
        "Yardım"
      );
      const report = await run(
        fake,
        {
          app: { name: "Deneme", surface },
          routes: [],
          tours: {
            open: async () => {
              fake.current = "Yardım";
            },
          },
        },
        ["tours"]
      );
      expect(
        report.findings.map(({ screen, rule, target }) => [
          screen,
          rule,
          target,
        ])
      ).toEqual(
        left.map((name) => [
          "Rehber turu › Programı tanıyın",
          "tour.menu-missing",
          name,
        ])
      );
    }
  );

  // 3.5: a step's animation that stands still, or two kinds drawn alike, is a finding.
  test("should report a still tour animation and two kinds drawn alike", async () => {
    const click = { variant: "click", drawing: "<g/>", isMoving: true };
    const fake = new FakePage(
      {
        Yardım: {
          url: "app://x/#/help",
          tours: {
            one: {
              title: "Bir",
              steps: [
                { id: "a", motion: click },
                { id: "b", motion: { ...click, variant: "drag" } },
                { id: "c", motion: { ...click, isMoving: false } },
                {
                  id: "d",
                  motion: { variant: "type", drawing: "<i/>", isMoving: true },
                },
                { id: "e" },
              ],
            },
          },
        },
      },
      "Yardım"
    );
    const report = await run(
      fake,
      {
        routes: [],
        tours: {
          open: async () => {
            fake.current = "Yardım";
          },
        },
      },
      ["tours"]
    );
    expect(rules(report)).toEqual([
      "Rehber turu › Bir | tour.motion-alike",
      "Rehber turu › Bir | tour.motion-still",
    ]);
    expect(report.findings[0]?.message).toBe(
      '"drag" animasyonu "click" ile aynı çiziliyor (Rehber turu › Bir)'
    );
  });

  test("should report a tour list that cannot be opened", async () => {
    const fake = new FakePage({ Bugün: { url: "app://x/#/b" } }, "Bugün");
    const report = await run(
      fake,
      {
        tours: {
          open: async () => {
            throw new Error("Yardım yok\nayrıntı");
          },
        },
      },
      ["tours"]
    );
    expect(rules(report)).toEqual(["Rehber turları | tour.unreachable"]);
    expect(report.findings[0]?.message).toBe(
      "Turların listesi açılamadı: Yardım yok"
    );
  });

  test("should report a program without tours, and leave a web page without them alone", async () => {
    const fake = new FakePage({ Yardım: { url: "app://x/#/help" } }, "Yardım");
    const none = await run(fake, { tours: { open: async () => undefined } }, [
      "tours",
    ]);
    expect(rules(none)).toEqual(["Rehber turları | tour.none"]);
    expect(none.findings[0]?.message).toBe("Yardım hiç rehber turu vermiyor");
    expect(rules(await run(fake, {}, ["tours"]))).toEqual([
      "Rehber turları | tour.none",
    ]);
    const web = { app: { name: "Web", surface: "web" as const } };
    expect(rules(await run(fake, web, ["tours"]))).toEqual([]);
  });

  test("should report a step's target that cannot be pressed once it stands still", async () => {
    const fake = new FakePage(
      {
        Yardım: {
          url: "app://x/#/help",
          tours: {
            one: {
              title: "Bir",
              steps: [
                { id: "off", blocked: "disabled" },
                { id: "under", blocked: "covered" },
                { id: "unseen", blocked: "hidden" },
                { id: "moving", blocked: "covered", standsAfter: 3 },
                { id: "free" },
              ],
            },
          },
        },
      },
      "Yardım"
    );
    const report = await run(
      fake,
      {
        tours: {
          open: async () => {
            fake.current = "Yardım";
          },
        },
      },
      ["tours"]
    );
    expect(report.findings.map(({ rule, target }) => [rule, target])).toEqual([
      ["tour.target-blocked", "off"],
      ["tour.target-blocked", "under"],
      ["tour.target-blocked", "unseen"],
    ]);
  }, 20_000);

  // 3.4.2, from oto-servis: a dirty form's discard question kept its dialog open against Escape.
  // 3.25.2: since ui 4.30 the main button is "Kaydet ve kapat", and the closer saved a form it had filled.
  test.each([true, "or-save"] as const)(
    "should answer a dirty form's discard question by its confirm when closing dialogs (%s)",
    async (asksDiscard) => {
      const fake = new FakePage(
        {
          Liste: {
            url: "app://x/#/l",
            controls: { "Kalem ekle": { go: "Soru" } },
          },
          Soru: { url: "app://x/#/l", escapeTo: "Liste", asksDiscard },
          Diğer: { url: "app://x/#/d" },
        },
        "Liste"
      );
      const report = await run(
        fake,
        {
          routes: ["Soru", "Diğer"].map((name) => ({
            name,
            open: async () => {
              fake.current = name;
            },
          })),
        },
        ["tour"]
      );
      // Closing Soru before Diğer answered its question once, with no Escape spent on it.
      expect(fake.clicked).toEqual(["discard"]);
      expect(fake.pressed).toEqual([]);
      expect(rules(report)).toEqual([]);
    }
  );

  // A flaky gate (reference "Can Yıldız", oto-servis "Tedarikçi siparişleri"):
  // under load a list's data arrived after the reading, the rows were drawn anew, the tagged
  // node went with them and the click waited five seconds for nothing.
  test("should click a control drawn anew after its reading on its new node, and report one that stays away", async () => {
    const fake = new FakePage(
      {
        Siparişler: {
          url: "app://x/#/s",
          controls: { "Can Yıldız": "mutate", Yenile: "mutate" },
          redraw: { "Can Yıldız": 1, Yenile: 1 },
          vanishOnRedraw: ["Yenile"],
        },
      },
      "Siparişler"
    );
    const report = await run(
      fake,
      { routes: [{ name: "Siparişler", open: async () => undefined }] },
      ["buttons"]
    );
    expect(fake.clicked).toEqual(["Can Yıldız"]);
    expect(rules(report)).toEqual(["Siparişler | button.failed"]);
    expect(report.findings[0]).toMatchObject({
      target: "Yenile",
      message: "Tıklanamadı: locator.click: Timeout 5000ms exceeded.",
    });
  });

  // A flaky gate (PDKS "Kapat" on "Düzeltmeler"): a notice's time ran out between the last reading
  // and the press. One that stays and cannot be pressed is still the finding.
  test("should not judge a notice's button that goes away while it is pressed", async () => {
    const fake = new FakePage(
      {
        Düzeltmeler: {
          url: "app://x/#/d",
          controls: { Kapat: "mutate", "Geri al": "fail-click" },
          redraw: { Kapat: 1 },
          vanishOnRedraw: ["Kapat"],
          notices: ["Kapat", "Geri al"],
        },
      },
      "Düzeltmeler"
    );
    const report = await run(
      fake,
      { routes: [{ name: "Düzeltmeler", open: async () => undefined }] },
      ["buttons"]
    );
    expect(report.findings.map(({ rule, target }) => [rule, target])).toEqual([
      ["button.failed", "Geri al"],
    ]);
  });

  // A gate of Ön Muhasebe: "Bildirimi kapat" of the screen before was pressed as the last control
  // of a draft that its own "Faturayı kes" had just issued, and the draft was no longer there.
  test("should close the notices an earlier screen left before it reads a screen's controls", async () => {
    const fake = new FakePage(
      { Taslak: { url: "app://x/#/t", controls: { Kes: "mutate" } } },
      "Taslak"
    );
    fake.leftNotices = 3;
    fake.noticeRunsOut = true;
    await run(
      fake,
      { routes: [{ name: "Taslak", open: async () => undefined }] },
      ["buttons"]
    );
    expect(fake.clicked).toEqual(["notice", "notice", "Kes"]);
  });

  // A flaky gate (oto-servis "Stok hareketleri 97", "Osman Kurt", "İleri"):
  // the sentinel tagged the control, then hovered and waited for the screen to settle; a screen
  // still drawing under load redrew in that wait and left the tag on a hidden node, which the
  // click waited five seconds for. The tag is now taken after the settle, and a node hidden
  // while the click waits is read again; one drawn and unclickable is still the finding.
  test("should tag a control after the screen settles, not on a node it hides meanwhile", async () => {
    const fake = new FakePage(
      {
        "Mal kabul": {
          url: "app://x/#/stok/mal-kabul",
          controls: {
            "Stok hareketleri 97": "mutate",
            "Osman Kurt": "mutate",
            Kapalı: "fail-click",
            "Eski satır": "mutate",
          },
          hideOnSettle: { "Stok hareketleri 97": 1, "Osman Kurt": 2 },
          // A row the list dropped while it settled is not judged.
          vanishOnSettle: ["Eski satır"],
        },
      },
      "Mal kabul"
    );
    const report = await run(
      fake,
      { routes: [{ name: "Mal kabul", open: async () => undefined }] },
      ["buttons"]
    );
    expect(fake.clicked).toEqual([
      "Stok hareketleri 97",
      "Osman Kurt",
      // Drawn and unclickable: one try, the finding.
      "Kapalı",
    ]);
    expect(rules(report)).toEqual(["Mal kabul | button.failed"]);
    expect(report.findings[0]).toMatchObject({ target: "Kapalı" });
  });

  test("should open a tab drawn anew after its reading on its new node, and fail on one that stays away", async () => {
    const fake = new FakePage(
      {
        Stok: {
          url: "app://x/#/stok",
          tabs: { "Tedarikçi siparişleri 2": "Siparişler", Eski: "Siparişler" },
          redraw: { "Tedarikçi siparişleri 2": 1, Eski: 2 },
          // Drawn late under load: the first readings show no tabs yet.
          tabsLate: 3,
        },
        Siparişler: { url: "app://x/#/stok/siparis" },
      },
      "Stok"
    );
    const report = await run(fake, {
      routes: [
        {
          name: "Stok",
          open: async () => {
            fake.current = "Stok";
          },
          tabs: ["Tedarikçi siparişleri", "Eski"],
        },
      ],
    });
    expect(report.screens.map(({ name }) => name)).toEqual([
      "Stok",
      "Stok › Tedarikçi siparişleri",
    ]);
    expect(rules(report)).toEqual(["Stok › Eski | tour.unreachable"]);
  });

  test("should go on after a control that cannot be tested, and skip a control that went away", async () => {
    let opened = 0;
    const fake = new FakePage(
      {
        A: {
          url: "app://a",
          controls: { Bir: "mutate", İki: "mutate", Üç: "mutate" },
        },
      },
      "A"
    );
    const report = await run(
      fake,
      {
        routes: [
          {
            name: "A",
            open: async () => {
              opened += 1;
              if (opened === 3) throw new Error("reset failed");
              if (opened === 4)
                fake.screens.A = {
                  url: "app://a",
                  controls: { Bir: "mutate" },
                };
            },
          },
        ],
        buttons: { shell: "none" },
      },
      ["buttons"]
    );
    expect(
      report.findings.map(({ rule, message }) => `${rule}: ${message}`)
    ).toEqual(["button.failed: Denetim sınanamadı: reset failed"]);
  });

  // 3.28: it passed with nothing pressed, and nobody was told.
  test("should say a screen that opened for the tour but not for the sentinel", async () => {
    let opened = 0;
    const fake = new FakePage(
      { A: { url: "app://a", controls: { Bir: "mutate" } } },
      "A"
    );
    fake.hoverFails = true;
    const open = async (): Promise<void> => {
      opened += 1;
      if (opened === 2) throw new Error("flaky");
    };
    const report = await run(
      fake,
      {
        routes: [
          { name: "A", open },
          { name: "B", open: async () => undefined },
        ],
        buttons: { shell: "none" },
      },
      ["buttons"]
    );
    expect(
      report.findings.map(
        ({ rule, screen, message, severity }) =>
          `${severity} ${rule} ${screen}: ${message}`
      )
    ).toEqual([
      "high button.unopened A: Ekran açılamadı, düğmelerine basılmadı: flaky",
    ]);
    expect(fake.clicked).toEqual(["Bir"]);
  });

  // 3.28: what was over the most of a screen was left out in silence, a shell control for good.
  test("should say what is over the most of a screen, and press a shell control on the next", async () => {
    const screen = (url: string, own: string) => ({
      url,
      controls: { [own]: "mutate", Yardım: "mutate" } as const,
      shell: ["Yardım"],
    });
    const fake = new FakePage(
      {
        A: screen("app://a", "Bir"),
        B: { ...screen("app://b", "İki"), controls: { Yardım: "mutate" } },
      },
      "A",
      ["A", "B"]
    );
    const report = await run(
      fake,
      {
        routes: [
          { name: "A", open: { menu: "A" } },
          { name: "B", open: { menu: "B" } },
        ],
        buttons: { maxPerScreen: 1 },
      },
      ["buttons"]
    );
    expect(
      report.findings
        .filter(({ rule }) => rule === "button.over-limit")
        .map(({ screen, message, detail }) => [screen, message, detail])
    ).toEqual([
      ["A", "1 düğmeye basılmadı: ekranda 2 düğme var, sınır 1", "Yardım"],
    ]);
    expect(fake.clicked.filter((label) => label === "Yardım")).toHaveLength(1);
  });

  test("should leave out what the rows of a table repeat", async () => {
    const fake = new FakePage(
      {
        A: {
          url: "app://a",
          controls: { Sil: "mutate" },
          inspection: {
            controls: [
              { key: "button|Sil|0", label: "Sil", inShell: false },
              {
                key: "button|Sil|1",
                label: "Sil",
                inShell: false,
                repeated: true,
              },
            ],
          },
        },
      },
      "A"
    );
    const report = await run(
      fake,
      {
        routes: [{ name: "A", open: async () => undefined }],
        buttons: { shell: "none", maxPerScreen: 1 },
      },
      ["buttons"]
    );
    expect(rules(report)).not.toContain("A | button.over-limit");
  });

  test("should leave a screen alone that does not open", async () => {
    const fake = new FakePage({ A: { url: "app://a" } }, "A");
    const report = await run(
      fake,
      { routes: [{ name: "Yok", open: { menu: "Yok" } }] },
      ["buttons"]
    );
    expect(rules(report)).toEqual(["Yok | tour.unreachable"]);
  });
});

describe("runQa: tasks", () => {
  const screens = (): Record<string, FakeScreen> => ({
    Liste: { url: "app://x/#/liste", heading: "Müşteriler" },
    Bugün: { url: "app://x/#/bugun" },
  });

  test("should measure clicks and keys and judge the budget, the path and the end", async () => {
    const fake = new FakePage(screens(), "Bugün", ["Bugün", "Liste"]);
    const reset = vi.fn(async () => undefined);
    const report = await run(
      fake,
      {
        app: { name: "Fake", surface: "desktop", reset },
        routes: [{ name: "Liste", open: { menu: "Liste" } }],
        tasks: [
          {
            name: "Ekle",
            start: "Liste",
            budget: { clicks: 2, keys: 5 },
            within: [/#\/liste/u, "#/bugun"],
            end: { url: "#/liste", heading: /Müşteri/u, text: /Kaydedildi/u },
            run: async () => {
              fake.input("click", 2);
              fake.input("key", 5);
              fake.added.set("Liste", ["Kaydedildi."]);
            },
          },
          {
            name: "Pahalı",
            start: { menu: "Liste" },
            budget: { clicks: 1, keys: 1 },
            within: ["#/bugun"],
            end: { url: "#/bugun", heading: "Bugün", text: "Silindi." },
            run: async () => {
              fake.input("click", 3);
              fake.input("key", 2);
            },
          },
          {
            name: "Çöken",
            budget: { clicks: 1 },
            run: async () => {
              fake.emit("pageerror", new Error("late"));
              throw new Error("locator not found\nlog");
            },
          },
          {
            name: "Başlamayan",
            start: { menu: "Yok" },
            budget: { clicks: 1 },
            run: async () => undefined,
          },
        ],
      },
      ["tasks"]
    );
    expect(
      report.tasks.map(
        ({ name, clicks, keys, passed }) =>
          `${name} ${clicks}/${keys} ${passed}`
      )
    ).toEqual([
      "Ekle 2/5 true",
      "Pahalı 3/2 false",
      "Çöken 0/0 false",
      "Başlamayan 0/0 false",
    ]);
    expect(
      report.findings.map(
        ({ screen, message, target }) => `${screen}: ${message} ${target ?? ""}`
      )
    ).toEqual([
      "Görev: Çöken: Görev tamamlanamadı: locator not found ",
      'Görev: Başlamayan: Görevin başlangıç ekranı açılamadı: Menüde "Yok" yok (görünenler: "Bugün", "Liste") ',
      "Görev: Pahalı: 3 tıklama (bütçe 1) ",
      "Görev: Pahalı: 2 tuş (bütçe 1) ",
      "Görev: Pahalı: Görev kullanıcıyı başka bir ekrana götürdü app://x/#/liste",
      'Görev: Pahalı: Görev beklenen ekranda bitmedi adres app://x/#/liste; başlık "Müşteriler"; metin Silindi. yok',
      "Görev: Çöken: Yakalanmamış hata: late ",
    ]);
    expect(reset).toHaveBeenCalled();
    expect(report.screens).toEqual([]);
  });
});

describe("runQa: the page session", () => {
  test("should listen once per page and hear errors, effects and native dialogs", async () => {
    const fake = new FakePage({ A: { url: "app://a" } }, "A");
    const dismiss = vi.fn(async () => undefined);
    const report = await run(
      fake,
      {
        routes: [
          {
            name: "A",
            open: async () => {
              fake.emit("crash", {});
              fake.emit("download", {});
              fake.emit("filechooser", {});
              fake.emit("dialog", { dismiss, message: () => "?" });
              fake.emit("dialog", {
                dismiss: () => Promise.reject(new Error("gone")),
                message: () => "?",
              });
            },
          },
        ],
      },
      ["tour"]
    );
    expect(rules(report)).toEqual(["A | error.crash"]);
    expect(dismiss).toHaveBeenCalledTimes(1);
    await run(fake, { routes: [{ name: "A", open: async () => undefined }] });
    expect(fake.listeners.get("pageerror")).toHaveLength(1);
  });
});

describe("runQa: typing as a dialog opens (3.18)", () => {
  test("should try the declared dialogs", async () => {
    const fake = new FakePage(
      { Kişiler: { url: "app://x/#/kisiler" } },
      "Kişiler",
      ["Kişiler"]
    );
    const report = await run(
      fake,
      {
        routes: [
          {
            name: "Kişiler",
            open: { menu: "Kişiler" },
            dialogs: [
              {
                name: "Yeni kişi",
                open: async () => {
                  throw new Error("Düğme yok");
                },
              },
            ],
          },
        ],
      },
      ["typing"]
    );
    expect(rules(report)).toEqual(["Kişiler › Yeni kişi | form.typing-failed"]);
  });

  test("should come before the tasks, which may use up the record a dialog opens on", async () => {
    const fake = new FakePage(
      { Kişiler: { url: "app://x/#/kisiler" } },
      "Kişiler",
      ["Kişiler"]
    );
    const order: string[] = [];
    await run(
      fake,
      {
        routes: [
          {
            name: "Kişiler",
            open: { menu: "Kişiler" },
            dialogs: [
              {
                name: "Kişiyi düzenle",
                open: async () => {
                  order.push("pencere");
                  throw new Error("Kayıt yok");
                },
              },
            ],
          },
        ],
        tasks: [
          {
            name: "Kişiyi sil",
            start: "Kişiler",
            budget: { clicks: 1 },
            end: { url: "#/kisiler" },
            run: async () => {
              order.push("görev");
            },
          },
        ],
      },
      ["tasks", "typing"]
    );
    expect(order).toEqual(["pencere", "görev"]);
  });
});
