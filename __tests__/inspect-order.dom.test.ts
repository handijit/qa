import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectOrder from "../lib/probes/inspect-order";
import type { OrderOptions } from "../lib/probes/inspect-order";

const OPTIONS: OrderOptions = {
  content: "main",
  shell: "nav",
  rhythm: "16px",
  references: ["Müşteri", "Plaka"],
  cardPadding: "20px 24px",
  cardHeading: "18px",
  cardRadius: "14px",
  listPanel: ".panel",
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

describe("inspectOrder: bare content", () => {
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

  test("should say that the pointer is over the page it read", () => {
    const page = `<main><section style="${CARD}"><p>Kartta</p></section></main>`;
    expect(inspect(page)).not.toHaveProperty("isPointed");
    const matches = Element.prototype.matches;
    const over = vi
      .spyOn(Element.prototype, "matches")
      .mockImplementation(function (this: Element, selector: string) {
        return selector === ":hover" || matches.call(this, selector);
      });
    expect(inspect(page).isPointed).toBe(true);
    over.mockRestore();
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

describe("inspectOrder: touching blocks", () => {
  test("should measure what a box of display: contents holds as its siblings", () => {
    // The field to add a line with, as domain-commercial-document 2.32.1 wraps it.
    const page = (top: number) =>
      inspect(`
        <main style="${GROUND}">
          <section style="${CARD}" data-box="0 0 600 600">
            <div data-box="0 0 600 40">
              <div style="display: contents" data-box="0 0 0 0">
                <div style="display: contents" data-box="0 0 0 0">
                  <div data-box="0 0 600 40"><input style="${CARD}" data-box="0 0 600 40"></div>
                </div>
              </div>
            </div>
            <div style="display: contents" data-box="0 0 0 0">
              <table data-box="0 ${String(top)} 600 200"><tbody><tr><td>Kalem</td></tr></tbody></table>
            </div>
          </section>
        </main>
      `)
        .issues.filter(({ rule }) => rule === "layout.touching-blocks")
        .map(({ detail }) => detail);
    expect(page(56)).toEqual([]);
    expect(page(44)).toEqual(["4px < 16px"]);
  });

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

  test("should take the strip of the chosen rows' actions as a part of its table", () => {
    const strip = (
      style: string,
      width = 600,
      table = '<table data-box="0 48 600 200"></table>'
    ) =>
      inspect(`
        <main>
          <div style="${CARD}; border-radius: 14px" data-box="0 0 600 300">
            <div style="${style}" data-box="0 0 ${String(width)} 48">
              <p data-box="12 8 100 32">2 seçildi</p>
              <button type="button" data-box="450 8 138 32">Sil</button>
            </div>
            <i style="display: none"></i>
            ${table}
          </div>
        </main>
      `).issues.map(({ rule }) => rule);
    const own = "background-color: rgb(230, 240, 255)";
    expect(strip(`${own}; border-bottom: 1px solid blue`)).toEqual([]);
    // Without its ground, its rule or the table's width it is a toolbar stuck to the table.
    for (const style of ["border-bottom: 1px solid blue", own])
      expect(strip(style)).toEqual([
        "layout.touching-blocks",
        "layout.card-padding",
      ]);
    expect(strip(`${own}; border-bottom: 1px solid blue`, 500)).toEqual([
      "layout.touching-blocks",
    ]);
    // A table wider than its card, scrolled sideways: as wide as what is seen of it.
    const wide = (box: string) =>
      strip(
        `${own}; border-bottom: 1px solid blue`,
        600,
        `<div style="overflow-x: auto" data-box="${box}"><table data-box="0 48 1100 200"></table></div>`
      );
    expect(wide("0 48 600 215")).not.toContain("layout.touching-blocks");
    expect(wide("0 48 500 215")).toContain("layout.touching-blocks");
  });

  test("should take the line under a table that shows more rows as a part of it", () => {
    const foot = (
      style: string,
      { left = 0, top = 200, width = 600 } = {},
      table = '<div><table data-box="0 0 600 200"></table></div>'
    ) =>
      inspect(`
        <main>
          <div style="${CARD}; border-radius: 14px" data-box="0 0 600 300">
            ${table}
            <div style="${style}" data-box="${String(left)} ${String(top)} ${String(width)} 50">
              <button type="button" data-box="24 ${String(top + 12)} 138 26">Daha fazla göster</button>
            </div>
          </div>
        </main>
      `).issues.map(({ rule }) => rule);
    const line = "border-top: 1px solid blue";
    expect(foot(line)).toEqual([]);
    expect(foot(line, {}, '<table data-box="0 0 600 200"></table>')).toEqual(
      []
    );
    // A table wider than its card, scrolled sideways: the line is as wide as what is seen of it.
    const wide = (box: string, more = "overflow-x: auto") =>
      `<div><div style="${more}" data-box="${box}"><table data-box="0 0 1100 200"></table></div></div>`;
    expect(foot(line, {}, wide("0 0 600 200"))).not.toContain(
      "layout.touching-blocks"
    );
    // Without its rule, the table's width or its place right under it, it is a toolbar too close.
    for (const issues of [
      foot(""),
      foot(line, { width: 500 }),
      foot(line, { left: 20, width: 580 }),
      foot(line, { top: 202 }),
      foot(line, {}, wide("0 0 500 200")),
      foot(line, {}, wide("0 0 600 200", "")),
      foot(
        line,
        {},
        `<section style="${CARD}" data-box="0 0 600 200"></section>`
      ),
    ])
      expect(issues).toContain("layout.touching-blocks");
  });

  test("should leave the strip of tabs and the bottom bar of a program right on its page", () => {
    const page = (name: string, strip = "hd-tab-strip") =>
      inspect(`
        <main><div>
          <nav class="${strip}" style="${CARD}" data-box="0 -44 600 44"><p data-box="12 -40 100 20">Müşteriler</p></nav>
          <div data-box="0 0 600 500"><dl data-box="0 0 600 500"></dl></div>
          <footer class="${name}" style="${CARD}" data-box="0 500 600 52"><p data-box="12 510 200 20">Kasa 100,00 TL</p></footer>
        </div></main>
      `).issues.map(({ rule }) => rule);
    expect(page("hd-status-bar")).toEqual([]);
    expect(page("toplamlar")).toEqual(["layout.touching-blocks"]);
    expect(page("hd-status-bar", "sekmeler")).toEqual([
      "layout.touching-blocks",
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
          <section style="${CARD}" data-box="0 260 300 20"><p>Alt sol</p></section>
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

  test("should leave a band stuck over the content it scrolls over alone", () => {
    // The save bar stuck at the pane's foot covers the fields' padding: its gap to the last field
    // is the scroll position's. Below the fields' box, the same bar is measured.
    const html = (logo: string, bar: string, save: string) => `
      <main>
        <div style="${CARD}">
          <div data-box="0 0 600 300">
            <p data-box="24 20 400 20">Logo yalnız belgelerde görünür.</p>
            <button type="button" data-box="${logo}">Logo yükle</button>
          </div>
          <footer style="position: sticky; ${CARD}" data-box="${bar}">
            <button type="button" data-box="${save}">Kaydet</button>
          </footer>
        </div>
      </main>`;
    expect(
      inspect(html("24 239 100 40", "0 280 600 60", "480 290 100 40")).issues
    ).toEqual([]);
    expect(
      inspect(html("24 259 100 40", "0 300 600 60", "480 300 100 40")).issues
    ).toEqual([
      {
        rule: "layout.touching-blocks",
        target:
          'div "Logo yalnız belgelerde görünür. Logo yük" ↔ footer "Kaydet"',
        detail: "1px < 16px",
      },
    ]);
  });

  test("should not count what a scroller scrolled away as above its top", () => {
    // The settings page scrolled to its fourth card: the first is above the strip, not drawn.
    const html = (top: number) => `
      <main>
        <section style="${CARD}" data-box="0 0 600 40"><p>Lisans iptal edildi.</p></section>
        <div data-box="0 ${String(top)} 600 400">
          <div style="overflow-y: auto" data-box="0 ${String(top)} 600 400">
            <section style="${CARD}" data-box="0 -900 600 900"><p>Firma</p></section>
            <section style="${CARD}" data-box="0 ${String(top)} 600 900"><p>Yedekleme</p><button type="button" data-box="20 80 100 40">Yedek al</button></section>
          </div>
        </div>
      </main>`;
    const gaps = (top: number) =>
      inspect(html(top)).issues.flatMap(({ target, detail }) =>
        target.startsWith('section "Lisans') ? [detail] : []
      );
    expect(gaps(56)).toEqual([]);
    expect(gaps(46)).toEqual(["6px < 16px"]);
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
  test("should find the chosen tab outside the seen part of its strip", () => {
    const strip = (box: string, more = "overflow-x: auto"): string =>
      `<div style="${more}" data-box="0 0 500 40"><div role="tablist">
        <button role="tab">Tümü</button>
        <button role="tab" aria-selected="true" data-box="${box}">Kurallar</button>
      </div></div>`;
    const { issues } = inspect(`<main>
      ${strip("460 0 90 40")}${strip("401 0 100 40")}${strip("460 0 90 40", "")}
      <nav style="overflow-x: hidden" data-box="100 0 400 40"><a href="#a" aria-current="page" data-box="80 0 60 40">Açık</a></nav>
    </main>`);
    expect(
      issues.filter(({ rule }) => rule === "tabs.selected-hidden")
    ).toMatchObject([{ detail: "50px" }, { detail: "20px" }]);
  });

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

describe("inspectOrder: every reference is a link", () => {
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

describe("inspectOrder: a record's own identity (3.3.1)", () => {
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

describe("inspectOrder: row actions and a tab's own list", () => {
  const table = (head: string, cells: string[]): string => `
    <main><section style="${CARD}"><table>
      <thead><tr><th>Ad</th>${head}</tr></thead>
      <tbody>${cells.map((cell) => `<tr><td>Kayıt</td>${cell}</tr>`).join("")}</tbody>
    </table></section></main>`;
  const HIDDEN = '<th><span data-box="0 0 1 1">İşlem</span></th>';
  const found = (html: string) =>
    inspect(html).issues.filter(({ rule }) =>
      /row-actions|panel-primary/u.test(rule)
    );

  test("should find buttons that leave room at the table's right", () => {
    expect(
      found(
        table(HIDDEN, [
          '<td data-box="400 0 300 40" style="padding-right: 20px"><button data-box="410 0 60 32">Sil</button></td>',
          '<td data-box="400 40 300 40"></td>',
        ])
      )
    ).toMatchObject([{ rule: "layout.row-actions", detail: "210px" }]);
  });

  test("should allow buttons at the right edge, a named column and a cell of a field", () => {
    const away =
      '<td data-box="400 0 300 40"><button data-box="410 0 60 32">Aç</button></td>';
    expect(
      found(
        table(HIDDEN, [
          '<td data-box="400 0 300 40" style="padding-right: 20px"><button data-box="620 0 60 32">Sil</button></td>',
          '<td data-box="400 40 300 40"><input data-box="410 0 60 32" /></td>',
        ])
      )
    ).toEqual([]);
    expect(found(table("<th>Belge</th>", [away]))).toEqual([]);
    expect(
      found(`<main><table><tbody><tr>${away}</tr></tbody></table></main>`)
    ).toEqual([]);
  });

  test("should find a small list's add button in its card", () => {
    const panel = (content: string): string =>
      `<main><div class="panel"><section style="${CARD}">${content}</section></div></main>`;
    const list = "<table><tbody><tr><td>Mutfak</td></tr></tbody></table>";
    for (const name of ["Yeni departman", "Departman ekle"])
      expect(found(panel(`<button>${name}</button>${list}`))).toEqual([
        {
          rule: "layout.panel-primary",
          target: `button "${name}"`,
          detail: 'table "Mutfak"',
        },
      ]);
    expect(found(panel(`<button>Yazdır</button>${list}`))).toEqual([]);
    expect(
      found(panel(`<button>Satır ekle</button>${list}<button>Kaydet</button>`))
    ).toEqual([]);
    expect(found(panel(`<button>Yeni oda</button>${list}${list}`))).toEqual([]);
  });

  test("should leave a button of what stands beside the list", () => {
    const beside = (side: string): string =>
      `<main><div class="panel"><section style="${CARD}">${list}</section>${side}</div></main>`;
    const list = "<table><tbody><tr><td>Ekmek</td></tr></tbody></table>";
    const add = `<section style="${CARD}"><button>Yeni müşteri</button></section>`;
    expect(found(beside(`<aside>${add}</aside>`))).toEqual([]);
    expect(found(beside(`<div role="complementary">${add}</div>`))).toEqual([]);
    // A card of its own is no excuse for the list's button.
    expect(found(beside(add))).toMatchObject([
      { rule: "layout.panel-primary", target: 'button "Yeni müşteri"' },
    ]);
  });
});

describe("inspectOrder: the page's edges", () => {
  test("should read the title's size, a page's own title only", () => {
    expect(
      inspect(
        `<main data-box="260 72 1020 728"><h1 style="font-size: 24px">Stok</h1></main>`
      ).edges
    ).toEqual({ left: 0, right: 100, title: 24 });
  });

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

describe("inspectOrder: inside a card (3.6)", () => {
  // A card as ui's Card draws it: a frame with the card's corner.
  const ROUND = `${CARD}; border-radius: 14px`;

  test("should find text and a control against the card's border, the closest named", () => {
    // A card with no padding: the title and button at the edge.
    const { issues } = inspect(`
      <main style="${GROUND}" data-box="260 72 1020 728">
        <ul data-box="284 160 980 200">
          <li data-box="284 160 300 200">
            <div style="${ROUND}" data-box="284 160 300 200">
              <h2 data-box="285 161 200 30">Yedekleme</h2>
              <p data-box="285 195 298 20">Son yedek: 19.12.2026</p>
              <button type="button" style="background-color: rgb(235, 238, 245)" data-box="285 325 298 34">Şimdi yedekle</button>
            </div>
          </li>
        </ul>
      </main>
    `);
    expect(issues).toEqual([
      {
        rule: "layout.card-padding",
        target:
          'h2 "Yedekleme" | p "Son yedek: 19.12.2026" | button "Şimdi yedekle"',
        detail: "3 öğe; en yakını sol 0px < 20px",
      },
      // jsdom's default h2 is 24 px, as a browser's: a page size, not a card title.
      {
        rule: "layout.card-heading",
        target: 'h2 "Yedekleme"',
        detail: "24px > 18px",
      },
    ]);
  });

  test("should pass content that keeps the padding, measuring padded text at its content", () => {
    const { issues } = inspect(`
      <main style="${GROUND}" data-box="260 72 1020 728">
        <div style="${ROUND}" data-box="284 160 300 200">
          <h2 style="font-size: 18px" data-box="309 181 250 24">Yedekleme</h2>
          <p style="padding: 0 24px" data-box="285 215 298 20">Kendi boşluğu olan satır</p>
          <button type="button" style="background-color: rgb(235, 238, 245)" data-box="309 305 120 34">Yedekle</button>
        </div>
      </main>
    `);
    expect(issues).toEqual([]);
  });

  test("should leave a table, a framed block's own text and a frame without the card's corner", () => {
    const { issues } = inspect(`
      <main style="${GROUND}" data-box="260 72 1020 728">
        <div style="${ROUND}" data-box="284 100 900 300">
          <table data-box="285 101 898 200"><tbody><tr><td data-box="285 101 100 40">Kalem</td></tr></tbody></table>
          <div style="background-color: rgb(230, 240, 255); border-radius: 10px" data-box="309 300 400 60">
            <span data-box="312 330 300 20">Bilgi kenarda ama kendi kutusunda</span>
          </div>
        </div>
        <div style="${CARD}" data-box="284 420 900 100"><p data-box="285 421 100 20">Köşesiz çerçeve</p></div>
      </main>
    `);
    expect(issues).toEqual([]);
  });

  test("should skip what is scrolled out of the card and take the padding as the page resolves it", () => {
    const html = `
      <main style="${GROUND}" data-box="260 72 1020 728">
        <div style="${ROUND}" data-box="284 100 300 200">
          <p data-box="300 120 200 20">Dar boşluk</p>
          <p data-box="290 150 200 20">Daha dar</p>
          <p data-box="309 290 200 40">Kaydırılmış</p>
        </div>
      </main>`;
    expect(inspect(html).issues).toEqual([
      {
        rule: "layout.card-padding",
        target: 'p "Dar boşluk" | p "Daha dar"',
        detail: "2 öğe; en yakını sol 5px < 20px",
      },
    ]);
    expect(inspect(html, { cardPadding: "4px" }).issues).toEqual([]);
    // A lane cut by its sideways-scrolling board is placed by the board, not by the card.
    document.body.innerHTML = "";
    const board = `
      <main style="${GROUND}" data-box="260 72 1020 728">
        <div style="${ROUND}" data-box="284 100 300 200">
          <div id="board" style="overflow-x: auto" data-box="305 121 258 150">
            <section style="background-color: rgb(238, 241, 246)" data-box="400 121 182 150">Onay bekliyor</section>
          </div>
        </div>
      </main>`;
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
      configurable: true,
      get(this: HTMLElement) {
        return this.id === "board" ? 500 : 0;
      },
    });
    expect(inspect(board).issues).toEqual([]);
    // Up and down too: a list scrolling in the card.
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      get(this: HTMLElement) {
        return this.id === "board" ? 500 : 0;
      },
    });
    expect(
      inspect(board.replace("overflow-x: auto", "overflow-y: auto"), {}).issues
    ).toEqual([]);
    // Tokens the page does not resolve measure nothing.
    expect(
      inspect(html.replace("Dar boşluk</p>", "Dar boşluk</p><h2>Başlık</h2>"), {
        cardPadding: "var(--none)",
        cardHeading: "var(--none)",
        cardRadius: "var(--none)",
      }).issues
    ).toEqual([]);
  });

  test("should measure a band's content beside only, and leave a tinted lane and a band itself", () => {
    const { issues } = inspect(`
      <main style="${GROUND}" data-box="260 72 1020 728">
        <div style="${ROUND}" data-box="284 100 600 300">
          <div style="background-color: rgb(238, 241, 246); border-radius: 14px; padding: 12px" data-box="305 121 200 200">
            <div role="button" style="${CARD}" data-box="316 132 176 60">IE000035</div>
          </div>
          <footer style="border-top: 1px solid rgb(222, 227, 237)" data-box="285 360 598 39">
            <span data-box="305 372 200 16">4 kişi</span>
          </footer>
          <footer style="background-color: rgb(238, 241, 246)" data-box="285 330 598 30">
            <button type="button" style="background-color: rgb(29, 78, 216)" data-box="800 333 60 24">Kaydet</button>
          </footer>
        </div>
      </main>
    `);
    expect(issues).toEqual([]);
    // A band that is its own text (TableCard's footer: 16 / 24 px, a line above) is a band too.
    expect(
      inspect(`
        <main style="${GROUND}" data-box="260 72 1020 728">
          <div style="${ROUND}" data-box="284 100 600 300">
            <div style="border-top: 1px solid rgb(222, 227, 237); padding: 16px 24px" data-box="285 340 598 59">Prim, onaylanınca hesaba geçer.</div>
          </div>
        </main>`).issues
    ).toEqual([]);
    // Beside, a band's content keeps the padding too.
    expect(
      inspect(`
        <main style="${GROUND}" data-box="260 72 1020 728">
          <div style="${ROUND}" data-box="284 100 600 300">
            <footer style="border-top: 1px solid rgb(222, 227, 237)" data-box="285 360 598 39">
              <span data-box="293 372 200 16">4 kişi</span>
            </footer>
          </div>
        </main>`).issues
    ).toEqual([
      {
        rule: "layout.card-padding",
        target: 'span "4 kişi"',
        detail: "1 öğe; en yakını sol 8px < 20px",
      },
    ]);
  });

  test("should take a foot whose ground is drawn under its content for a band", () => {
    const html = `
      <main style="${GROUND}" data-box="260 72 1020 728">
        <div style="${ROUND}" data-box="284 100 600 300">
          <footer data-box="285 340 598 59">
            <button type="button" style="background-color: rgb(29, 78, 216)" data-box="760 354 100 30">Kaydet</button>
          </footer>
        </div>
      </main>`;
    const real = window.getComputedStyle.bind(window);
    const drawn = document.createElement("i");
    const draw = (css: string): void => {
      drawn.style.cssText = css;
      vi.spyOn(window, "getComputedStyle").mockImplementation(
        (element, pseudo) =>
          pseudo === "::before"
            ? element.matches("footer")
              ? new Proxy(drawn.style, {
                  get: (style, key) => {
                    if (key === "content") return '""';
                    const value: unknown = Reflect.get(style, key);
                    return typeof value === "function"
                      ? (value.bind(style) as unknown)
                      : value;
                  },
                })
              : drawn.style
            : real(element)
      );
    };
    draw("position: absolute; border-top: 1px solid rgb(222, 227, 237)");
    expect(inspect(html).issues).toEqual([]);
    draw("position: absolute");
    expect(inspect(html).issues).toEqual([
      {
        rule: "layout.card-padding",
        target: 'button "Kaydet"',
        detail: "1 öğe; en yakını alt 15px < 20px",
      },
    ]);
  });

  test("should find side-by-side cards whose action rows do not line up at the foot (3.7)", () => {
    const row = (foot: number) => `
      <main style="${GROUND}" data-box="260 72 1020 728">
        <ul data-box="284 100 900 260">
          <li data-box="284 100 290 260"><div style="${ROUND}" data-box="284 100 290 260">
            <p data-box="309 121 240 60">Yedekleme, uzun açıklama</p>
            <div data-box="309 315 240 24"><button type="button" style="background-color: rgb(235, 238, 245)" data-box="309 315 120 24">Şimdi yedekle</button></div>
          </div></li>
          <li data-box="600 100 290 260"><div style="${ROUND}" data-box="600 100 290 260">
            <p data-box="625 121 240 20">Yazıcı</p>
            <div data-box="625 ${foot - 24} 240 24"><button type="button" style="background-color: rgb(235, 238, 245)" data-box="625 ${foot - 24} 80 24">Ayarla</button></div>
          </div></li>
          <li data-box="900 100 280 200"><div style="${ROUND}" data-box="900 100 280 200">
            <p data-box="925 121 200 20">Başka satırda</p>
            <div data-box="925 255 200 24"><button type="button" style="background-color: rgb(235, 238, 245)" data-box="925 255 80 24">Aç</button></div>
          </div></li>
        </ul>
      </main>`;
    expect(inspect(row(339)).issues).toEqual([]);
    expect(inspect(row(169)).issues).toEqual([
      {
        rule: "layout.card-actions",
        target:
          'div "Yedekleme, uzun açıklama Şimdi yedekle" | div "Yazıcı Ayarla"',
        detail: "170px",
      },
    ]);
  });

  test("should find a page-sized heading in a card and leave the record's level-1 title", () => {
    const { issues } = inspect(`
      <main style="${GROUND}" data-box="260 72 1020 728">
        <div style="${ROUND}" data-box="284 100 600 200">
          <h1 style="font-size: 28px" data-box="309 121 300 36">34 ABC 123</h1>
          <h2 style="font-size: 24px" data-box="309 170 300 30">Yedekleme</h2>
          <h3 style="font-size: 18px" data-box="309 210 300 24">Yazıcı ayarları</h3>
          <div role="heading" aria-level="2" style="font-size: 32px" data-box="309 240 300 36">Bugün</div>
        </div>
      </main>
    `);
    expect(issues).toEqual([
      {
        rule: "layout.card-heading",
        target: 'h2 "Yedekleme" | div[role=heading] "Bugün"',
        detail: "32px > 18px",
      },
    ]);
  });
});

// 3.13: the lines of a calendar's resource view are one chart.
test("inspectOrder: a calendar's lines are not blocks, what stands around it is", () => {
  const line = (name: string, top: number): string =>
    `<div role="group" aria-label="${name}" style="${CARD}" data-box="0 ${String(top)} 600 40"><p data-box="0 ${String(top)} 90 20">${name}</p><button data-box="100 ${String(top)} 90 40">Kiralama</button></div>`;
  const lines = `<div>${line("34 KRL 101", 0)}${line("34 KRL 103", 46)}</div>`;
  const touching = (body: string): number =>
    inspect(`<main>${body}</main>`).issues.filter(
      ({ rule }) => rule === "layout.touching-blocks"
    ).length;
  const calendar = `<div role="group" aria-describedby="how"><span id="how" data-box="0 0 1 1">Oklarla gezin</span>${lines}</div>`;
  expect(touching(calendar)).toBe(0);
  // The same lines in any other group are still blocks.
  expect(touching(lines)).toBe(1);
  expect(
    touching(`<div role="group" aria-describedby="gone">${lines}</div>`)
  ).toBe(1);
  expect(
    touching(
      `<div>${calendar}<div style="${CARD}" data-box="0 90 600 40"><p data-box="0 90 90 20">Altı</p></div></div>`
    )
  ).toBe(1);
});

// 3.20: a chart's table for a screen reader is clipped in a box of one pixel, at its own size.
test("inspectOrder: what a box of one pixel clips is no block", () => {
  const read = (overflow: string): string[] =>
    inspect(
      `<main><div style="${CARD}" data-box="0 0 600 40"><p data-box="0 0 90 20">Kilo</p></div>
        <div data-box="0 42 600 1"><div style="overflow: ${overflow}" data-box="0 42 1 1"><table data-box="0 42 300 80"><tbody><tr><td data-box="0 42 90 20">71 kg</td></tr></tbody></table></div></div></main>`
    )
      .issues.map(({ rule }) => rule)
      .filter((rule) => rule === "layout.touching-blocks");
  expect(read("hidden")).toEqual([]);
  // A small box that clips nothing hides nothing.
  expect(read("visible")).toEqual([]);
});
