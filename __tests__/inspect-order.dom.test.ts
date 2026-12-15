import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectOrder from "../lib/probes/inspect-order";
import type { OrderOptions } from "../lib/probes/inspect-order";

const OPTIONS: OrderOptions = {
  content: "main",
  shell: "nav",
  rhythm: "16px",
  references: ["Müşteri", "Plaka"],
};

// jsdom has no layout: an element reads its box from `data-box="left top width height"`
// (default 100 × 20 at the origin); the rhythm's ruler reads its inline height.
const boxOf = (element: Element): DOMRect => {
  const ruler = (element as HTMLElement).style?.height;
  const [left = 0, top = 0, width = 100, height = 20] = (
    element.getAttribute("data-box") ??
    (ruler ? `0 0 1 ${parseFloat(ruler)}` : "")
  )
    .split(" ")
    .filter(Boolean)
    .map(Number);
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
  } as DOMRect;
};

beforeEach(() => {
  // jsdom draws no canvas: no measuring unless a test brings one.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return boxOf(this);
    }
  );
  Object.defineProperty(Element.prototype, "clientWidth", {
    configurable: true,
    get(this: Element) {
      return boxOf(this).width;
    },
  });
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const inspect = (html: string, options: Partial<OrderOptions> = {}) => {
  document.body.innerHTML = html;
  return inspectOrder({ ...OPTIONS, ...options });
};

const GROUND = "background-color: rgb(244, 246, 251)";
const CARD =
  "background-color: rgb(255, 255, 255); border: 1px solid rgb(222, 227, 237)";

describe("inspectOrder: bare content (R2)", () => {
  test("should find text and controls on the pane's ground, three named and all counted", () => {
    const { issues } = inspect(`
      <main style="${GROUND}">
        <section>
          <p>Müşteri</p><p>Ahmet</p><p>Tarih</p>
          <button type="button" style="background-color: transparent">Kalem ekle</button>
        </section>
      </main>
    `);
    expect(issues).toEqual([
      {
        rule: "layout.bare-content",
        target: 'p "Müşteri" | p "Ahmet" | p "Tarih"',
        detail: "4 öğe",
      },
    ]);
  });

  test("should allow the heading block and the tabs, and read text in a card or a control as theirs", () => {
    const { issues } = inspect(`
      <main style="${GROUND}">
        <div>
          <header><h1>İş emirleri</h1><p>Bugün 4 iş</p><button type="button">Yeni</button></header>
          <div role="tablist"><button role="tab" type="button">Açık</button><button role="tab" type="button">Tümü</button></div>
        </div>
        <section style="${CARD}"><p>Müşteri</p></section>
        <button type="button" style="background-color: rgb(255, 255, 255)"><span>Süz</span></button>
        <button type="button" style="background-color: transparent"><span>Kart değil</span></button>
      </main>
    `);
    expect(issues).toEqual([
      {
        rule: "layout.bare-content",
        target: 'button "Kart değil"',
        detail: "1 öğe",
      },
    ]);
  });

  test("should leave a page whose heading sits in a card to its blocks", () => {
    const { issues } = inspect(`
      <main>
        <header style="${CARD}"><h1>34 ABC 123</h1></header>
        <section style="${CARD}"><p>Özet</p></section>
      </main>
    `);
    expect(issues).toEqual([]);
  });

  test("should read nothing while a dialog is open or without a content pane", () => {
    expect(
      inspect(`<main><p>Zemin</p></main><div role="dialog"><p>Form</p></div>`)
    ).toEqual({ issues: [], edges: null });
    expect(inspect("<div><p>Zemin</p></div>")).toEqual({
      issues: [],
      edges: null,
    });
  });

  test("should skip what is hidden, ignored, in a menu or in the shell", () => {
    const { issues } = inspect(`
      <main style="${GROUND}">
        <section style="${CARD}"><p>Kartta</p></section>
        <p hidden>Gizli</p>
        <p style="display: none">Yok</p>
        <p style="visibility: hidden">Görünmez</p>
        <p style="opacity: 0">Saydam</p>
        <p aria-hidden="true">Okunmaz</p>
        <p data-box="0 0 0 0">Boyutsuz</p>
        <div data-qa-ignore><p>Yok sayılan</p></div>
        <div role="menu"><p>Menü</p></div>
        <nav><a href="#">Bugün</a></nav>
      </main>
    `);
    expect(issues).toEqual([]);
  });
});

describe("inspectOrder: touching blocks (R3)", () => {
  test("should find a toolbar on its table and totals on the table", () => {
    const { issues } = inspect(`
      <main>
        <div style="${CARD}">
          <button type="button" data-box="0 0 100 40">Kalem ekle</button>
          <div data-box="0 40 600 200" data-testid="lines"><table data-box="0 40 600 200"></table></div>
          <dl data-box="0 246 600 60"><dt>Ara toplam</dt></dl>
          <section style="${CARD}" data-box="0 322 600 40"><p>Not</p></section>
        </div>
      </main>
    `);
    expect(issues).toEqual([
      {
        rule: "layout.touching-blocks",
        target: 'button "Kalem ekle" ↔ div[data-testid=lines]',
        detail: "0px < 16px",
      },
      {
        rule: "layout.touching-blocks",
        target: 'div[data-testid=lines] ↔ dl "Ara toplam"',
        detail: "6px < 16px",
      },
    ]);
  });

  test("should measure a padded wrapper by what it draws, not by its box", () => {
    const { issues } = inspect(`
      <main>
        <div style="${CARD}">
          <div data-box="0 0 600 72">
            <span data-box="0 0 0 0"></span>
            <i data-box="0 0 600 20" style="display: block"></i>
            <button type="button" data-box="24 16 100 40">Kalem ekle</button>
            <button type="button" data-box="130 16 100 40">Yazdır</button>
          </div>
          <div data-box="0 72 600 200"><table data-box="0 72 600 200"></table></div>
        </div>
      </main>
    `);
    expect(issues).toEqual([]);
  });

  test("should leave stacked choices, side by side blocks, overlaps and list items alone", () => {
    const { issues } = inspect(`
      <main>
        <div style="${CARD}">
          <button type="button" data-box="0 0 100 40">Bir</button>
          <div data-box="0 40 100 40"><button type="button" data-box="0 40 100 40">İki</button></div>
          <section style="${CARD}" data-box="0 100 300 100"><p>Sol</p></section>
          <section style="${CARD}" data-box="320 100 300 100"><p>Sağ</p></section>
          <section style="${CARD}" data-box="320 150 300 100"><p>Üstte</p></section>
          <ul>
            <li style="${CARD}" data-box="0 300 300 40">A</li>
            <li style="${CARD}" data-box="0 344 300 40">B</li>
          </ul>
          <table data-box="0 400 600 100"><tbody><tr><td><button type="button">Satır</button></td></tr></tbody></table>
        </div>
      </main>
    `);
    expect(issues).toEqual([]);
  });

  test("should take the rhythm as the page resolves it", () => {
    const html = `
      <main>
        <div style="${CARD}">
          <section style="${CARD}" data-box="0 0 300 100"><p>A</p></section>
          <section style="${CARD}" data-box="0 112 300 100"><p>B</p></section>
        </div>
      </main>`;
    expect(inspect(html, { rhythm: "12px" }).issues).toEqual([]);
    expect(inspect(html).issues).toEqual([
      {
        rule: "layout.touching-blocks",
        target: 'section "A" ↔ section "B"',
        detail: "12px < 16px",
      },
    ]);
  });

  test("should count a painted box as a frame only when it differs from what is behind it", () => {
    const { issues } = inspect(`
      <main>
        <div style="${CARD}">
          <div style="background-color: rgb(255, 255, 255)" data-box="0 0 300 40"><p>Aynı zemin</p></div>
          <div style="background-color: rgb(248, 249, 252)" data-box="0 40 300 40"><p>Bant</p></div>
          <div style="background-color: rgba(0, 0, 0, 0); border: 1px solid transparent" data-box="0 80 300 40"><p>Saydam</p></div>
        </div>
      </main>
    `);
    expect(issues).toEqual([]);
  });
});

describe("inspectOrder: tabs and placeholders", () => {
  test("should find a strip of one tab", () => {
    const { issues } = inspect(`
      <main>
        <div role="tablist"><button role="tab" type="button">Özet</button></div>
        <div role="tablist"><button role="tab" type="button">A</button><button role="tab" type="button">B</button></div>
      </main>
    `);
    expect(issues).toEqual([
      {
        rule: "layout.single-tab",
        target: 'button[role=tab] "Özet"',
        detail: "1 sekme",
      },
    ]);
  });

  test("should find a placeholder wider than its field, with or without padding", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: text.length * 7 }),
    } as unknown as CanvasRenderingContext2D);
    const { issues } = inspect(`
      <main style="${CARD}">
        <input placeholder="İş emri no, plaka, müşteri ya da araç" data-box="0 0 200 40" style="padding-left: 36px; padding-right: 12px" />
        <input placeholder="Ara" data-box="0 50 200 40" />
        <input placeholder="Dolu alanın ipucu görünmez" value="34" data-box="0 100 60 40" />
        <input placeholder="" data-box="0 150 60 40" />
        <textarea placeholder="Uzun bir not yazın" data-box="0 200 60 40"></textarea>
      </main>
    `);
    expect(issues).toEqual([
      {
        rule: "layout.clipped-placeholder",
        target: "input",
        detail: "259px > 152px",
      },
      {
        rule: "layout.clipped-placeholder",
        target: "textarea",
        detail: "126px > 60px",
      },
    ]);
  });

  test("should not measure without a canvas", () => {
    expect(
      inspect(
        `<main style="${CARD}"><input placeholder="Çok uzun bir ipucu metni" data-box="0 0 10 40" /></main>`
      ).issues
    ).toEqual([]);
  });
});

describe("inspectOrder: every reference is a link (R5)", () => {
  test("should find a read-only value naming another record as plain text", () => {
    const value = (label: string, inner: string) =>
      `<div data-ui-read-only><span data-ui-read-only-label>${label}</span><span>${inner}</span></div>`;
    const { issues } = inspect(`
      <main style="${GROUND}"><section style="${CARD}">
        ${value("Müşteri *", "Ahmet Kara")}
        ${value("PLAKA", '<button type="button" data-ui-record-link>34 ABC 123</button>')}
        ${value("Plaka", "–")}
        ${value("Tarih", "15.12.2026")}
        <div data-ui-read-only><span>Müşteri</span><span>Etiketsiz</span></div>
      </section></main>
    `);
    expect(issues).toEqual([
      {
        rule: "link.reference-text",
        target: 'div "Müşteri *Ahmet Kara"',
        detail: "müşteri",
      },
    ]);
  });
});

describe("inspectOrder: a record's own identity (R5, 3.3.1)", () => {
  test("should leave the record's own plate on its own page and flag another record's", () => {
    const value = (label: string, inner: string) =>
      `<div data-ui-read-only><span data-ui-read-only-label>${label}</span><span>${inner}</span></div>`;
    const { issues } = inspect(`
      <main style="${GROUND}">
        <header style="${CARD}"><h1>34 ORN 114 · Ford Focus</h1></header>
        <section style="${CARD}">
          ${value("Plaka", "34 ORN 114")}
          ${value("Müşteri", "Selin Özdemir")}
        </section>
      </main>
    `);
    expect(issues).toEqual([
      {
        rule: "link.reference-text",
        target: 'div "MüşteriSelin Özdemir"',
        detail: "müşteri",
      },
    ]);
  });
});

describe("inspectOrder: the page's edges (R1)", () => {
  test("should read the edges of the page's stack under its single-child wrappers", () => {
    const { edges } = inspect(`
      <main data-box="260 72 1020 728">
        <div data-box="290 100 960 600">
          <section data-box="290 100 960 600">
            <header data-box="290 100 960 40"></header>
            <div data-box="300 150 900 40"></div>
            <p hidden>gizli</p>
          </section>
        </div>
      </main>
    `);
    expect(edges).toEqual({ left: 290, right: 1250 });
  });

  test("should take the last wrapper itself when it holds nothing, and a card as a block", () => {
    expect(
      inspect(
        `<main data-box="260 72 1020 728"><div data-box="360 100 820 600"></div></main>`
      ).edges
    ).toEqual({ left: 360, right: 1180 });
    expect(
      inspect(`
        <main data-box="260 72 1020 728">
          <section data-box="288 100 964 200">
            <div style="${CARD}" data-box="288 100 964 200"><h2 data-box="310 120 900 20">Kayıtlar</h2></div>
          </section>
        </main>`).edges
    ).toEqual({ left: 288, right: 1252 });
    expect(inspect(`<main data-box="260 72 1020 728"></main>`).edges).toEqual({
      left: 260,
      right: 1280,
    });
  });
});
