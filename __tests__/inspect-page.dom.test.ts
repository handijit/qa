import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectPage from "../lib/probes/inspect-page";
import type { InspectOptions } from "../lib/probes/inspect-page";

const OPTIONS: InspectOptions = {
  menuItems: "nav a",
  bottomBarItems: "[data-bar] a",
  primary: ".primary",
  controls: 'button, a[href], [role="tab"]',
  shell: "nav, [data-bar]",
  crumb: "[data-crumb]",
  desktop: false,
};

// jsdom has no layout: every element reads its box from `data-box="left top width height"` (default
// a 100 × 20 box at the origin) and its scroll size from `data-scroll="width height"`.
const boxOf = (element: Element): DOMRect => {
  const [left = 0, top = 0, width = 100, height = 20] = (
    element.getAttribute("data-box") ?? ""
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

const sizeOf = (element: Element, axis: 0 | 1): number => {
  const scroll = element.getAttribute("data-scroll");
  const box = boxOf(element);
  const client = axis === 0 ? box.width : box.height;
  return scroll === null ? client : Number(scroll.split(" ")[axis]);
};

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return boxOf(this);
    }
  );
  for (const [name, read] of [
    ["clientWidth", (element: Element) => boxOf(element).width],
    ["clientHeight", (element: Element) => boxOf(element).height],
    ["scrollWidth", (element: Element) => sizeOf(element, 0)],
    ["scrollHeight", (element: Element) => sizeOf(element, 1)],
  ] as const) {
    Object.defineProperty(Element.prototype, name, {
      configurable: true,
      get(this: Element) {
        return read(this);
      },
    });
  }
  document.documentElement.setAttribute("data-box", "0 0 1280 800");
  vi.stubGlobal("innerHeight", 800);
});

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("data-box");
  document.documentElement.removeAttribute("data-scroll");
});

const inspect = (html: string) => {
  document.body.innerHTML = html;
  return inspectPage(OPTIONS);
};

describe("inspectPage: layout", () => {
  test("should find a page that scrolls sideways and the leaves that stick out", () => {
    document.documentElement.setAttribute("data-scroll", "2000 800");
    const result = inspect(
      '<div data-box="0 0 2000 20"><span data-box="1300 0 50 20">x</span></div><p>ok</p>'
    );
    expect(result.layout).toEqual([
      { rule: "overflow.page", target: 'span "x"', detail: "2000px / 1280px" },
    ]);
  });

  test("should find text cut without an ellipsis, and an ellipsis without the full text", () => {
    const result = inspect(`
      <div style="overflow: hidden" data-box="0 0 100 20" data-scroll="300 20">Uzun bir ad</div>
      <div style="overflow-y: clip" data-box="0 30 100 20" data-scroll="100 60">Satırlar</div>
      <div style="overflow: hidden; text-overflow: ellipsis" data-box="0 60 100 20" data-scroll="300 20">Üç noktalı</div>
      <div title="Tam ad"><div style="overflow: hidden; text-overflow: ellipsis" data-box="0 90 100 20" data-scroll="300 20">İpuçlu</div></div>
      <div style="overflow: visible" data-box="0 120 100 20" data-scroll="300 20">Taşan ama kesilmeyen</div>
      <div style="overflow: hidden" data-box="0 150 0 20" data-scroll="300 20">Boyutsuz</div>
    `);
    expect(
      result.layout.map(({ rule, target }) => `${rule} ${target}`)
    ).toEqual([
      'overflow.clipped-text div "Uzun bir ad"',
      'overflow.clipped-text div "Satırlar"',
      'overflow.ellipsis-no-tooltip div "Üç noktalı"',
    ]);
  });

  test("should read a line clamp as an ellipsis", () => {
    const result = inspect(
      '<div style="overflow: hidden; -webkit-line-clamp: 2" data-box="0 0 100 20" data-scroll="100 60" aria-label="Tam">Kırpık</div>'
    );
    expect(result.layout).toEqual([]);
  });

  test("should find controls off the window, below a fixed frame, or cut by an ancestor", () => {
    vi.stubGlobal("innerHeight", 800);
    const result = inspect(`
      <button data-box="1300 0 80 30">Sağda</button>
      <button data-box="-20 0 80 30">Solda</button>
      <div style="position: fixed" data-box="0 0 400 900"><button data-box="0 820 80 30">Altta</button></div>
      <div role="dialog" data-box="0 0 400 900"><button data-box="0 -10 80 30">Üstte</button></div>
      <div style="overflow: hidden" data-box="0 0 200 100">
        <button data-box="150 0 80 30">Kesik</button>
        <button data-box="0 -5 80 30">Yukarı kesik</button>
        <button data-box="0 90 80 30">Aşağı kesik</button>
        <button data-box="-5 0 80 30">Sola kesik</button>
        <button data-box="10 10 80 30">İçeride</button>
      </div>
      <div style="overflow: auto" data-box="0 0 200 100"><button data-box="1500 0 80 30">Kaydırılır</button></div>
      <button data-box="0 900 80 30">Sayfanın altında</button>
    `);
    expect(
      result.layout.map(
        ({ target, detail }) => `${target} ${detail.replace(/ by .*/u, "")}`
      )
    ).toEqual([
      'button "Sağda" x 1300..1380 / 1280',
      'button "Solda" x -20..60 / 1280',
      'button "Altta" y 820..850 / 800',
      'button "Üstte" y -10..20 / 800',
      'button "Kesik" cut',
      'button "Yukarı kesik" cut',
      'button "Aşağı kesik" cut',
      'button "Sola kesik" cut',
    ]);
  });
});

describe("inspectPage: a desktop program's document", () => {
  const desktop = (html: string) => {
    vi.stubGlobal("innerWidth", 1280);
    document.body.innerHTML = html;
    return inspectPage({ ...OPTIONS, desktop: true }).layout;
  };

  test("should take what a closed details holds for unseen, and its summary for seen (3.19.1)", () => {
    const folded = (open: string): string =>
      `<details ${open}><summary><button data-box="0 0 90 20">Aç</button></summary>
        <div style="overflow: hidden" data-box="0 20 900 0"><button data-box="0 40 90 20">İçeride</button></div></details>`;
    const read = (open: string) => {
      document.body.innerHTML = folded(open);
      const { layout, controls } = inspectPage(OPTIONS);
      return [
        layout.map(({ rule }) => rule),
        controls.map(({ label }) => label),
      ];
    };
    expect(read("")).toEqual([[], ["Aç"]]);
    expect(read("open")).toEqual([
      ["overflow.offscreen-control"],
      ["Aç", "İçeride"],
    ]);
  });

  test("should find the document scrolling and the deepest element reaching furthest", () => {
    document.documentElement.setAttribute("data-scroll", "1300 1240");
    const layout = desktop(`
      <div data-box="0 0 1280 800">
        <label data-box="0 1200 100 40"><input data-box="0 1200 100 40" style="clip: rect(0px, 0px, 0px, 0px)" aria-label="Gizli" /></label>
        <span data-box="0 1000 50 20">yakın</span>
        <i data-box="0 0 0 0"></i>
        <b data-box="1250 0 50 20">yan</b>
      </div>
    `);
    expect(layout).toEqual([
      {
        rule: "layout.document-scroll",
        target: 'input "Gizli"',
        detail: "+440px aşağı, +20px yana",
      },
    ]);
  });

  test("should leave a still document alone, and name no culprit when none reaches out", () => {
    expect(desktop('<div data-box="0 0 1280 800"></div>')).toEqual([]);
    document.documentElement.setAttribute("data-scroll", "1280 900");
    expect(desktop('<div data-box="0 0 1280 800"></div>')).toEqual([
      {
        rule: "layout.document-scroll",
        target: "",
        detail: "+100px aşağı, +0px yana",
      },
    ]);
  });

  test("should not hold a web page to it", () => {
    document.documentElement.setAttribute("data-scroll", "1280 3000");
    document.body.innerHTML = '<p data-box="0 2900 100 20">uzun</p>';
    expect(inspectPage(OPTIONS).layout).toEqual([]);
  });
});

describe("inspectPage: what the rules read", () => {
  test("should list visible texts with their attributes, leaving hidden, code and ignored parts out", () => {
    const result = inspect(`
      <nav><a href="#/a" title="Menü">Hesaplar</a></nav>
      <p>Bir <b>iki</b></p>
      <input placeholder="Ara" aria-label="Arama" />
      <p hidden>gizli</p><p aria-hidden="true">gizli</p><p style="display: none">gizli</p>
      <p style="visibility: hidden">gizli</p><p style="opacity: 0">gizli</p>
      <p style="clip: rect(0px, 0px, 0px, 0px)">gizli</p>
      <div hidden><p>gizli altında</p></div>
      <p data-box="0 0 1 1">nokta</p>
      <code>a.b</code><div data-qa-ignore><p>yok</p></div><svg><text>svg</text></svg>
    `);
    expect(result.texts).toEqual([
      { text: "Hesaplar", where: 'a "Hesaplar"', inShell: true },
      { text: "Menü", where: 'a "Hesaplar"', inShell: true },
      { text: "Bir", where: 'p "Bir iki"', inShell: false },
      { text: "iki", where: 'b "iki"', inShell: false },
      { text: "Ara", where: 'input "Arama"', inShell: false },
      { text: "Arama", where: 'input "Arama"', inShell: false },
    ]);
  });

  test("should tag the menu, bottom bar and tabs, and read the heading and links", () => {
    const result = inspect(`
      <nav><a href="#/a">Bugün</a><a href="#/b" hidden>Gizli</a><a href="#/c">Stok</a></nav>
      <div data-bar><a href="#/a">Bugün</a></div>
      <h2>Alt başlık</h2>
      <div role="tablist"><span role="tab">Özet</span><span role="tab" data-testid="t2">Geçmiş</span></div>
      <a href="https://example.org/x">dış</a><a href="#/a" target="_blank">yeni</a><a href="#/d" download>indir</a>
    `);
    expect(result.menu).toEqual([
      { label: "Bugün", index: 0 },
      { label: "Stok", index: 1 },
    ]);
    expect(document.querySelector('[data-qa-menu="1"]')?.textContent).toBe(
      "Stok"
    );
    expect(result.bottomBar).toEqual([{ label: "Bugün", index: 0 }]);
    expect(result.tabs.map(({ label }) => label)).toEqual(["Özet", "Geçmiş"]);
    expect(result.heading).toBe("Alt başlık");
    expect(result.links).toEqual([
      `${location.origin}${location.pathname}#/a`,
      `${location.origin}${location.pathname}#/c`,
    ]);
    expect(result.url).toBe(location.href);
    expect(result.hasDialog).toBe(false);
  });

  test("should read the rendered text when the browser gives it, and describe a nameless element", () => {
    Object.defineProperty(HTMLElement.prototype, "innerText", {
      configurable: true,
      get(this: HTMLElement) {
        return (this.textContent ?? "").toUpperCase();
      },
    });
    const result = inspect(
      '<button data-box="1300 0 80 30">Sağda</button><button data-box="1300 40 80 30"></button>'
    );
    Reflect.deleteProperty(HTMLElement.prototype, "innerText");
    expect(result.layout.map(({ target }) => target)).toEqual([
      'button "SAĞDA"',
      "button",
    ]);
  });

  test("should read a money-marked element whole, and leave native controls out", () => {
    const result = inspect(`
      <div data-qa-kind="money"><span>1.068</span>,00</div><span data-qa-kind="money"> </span>
      <button data-qa-native>Yazdır</button><label data-qa-native><button>Dosya seç</button></label>
      <button>Kaydet</button>
    `);
    expect(result.texts.filter((unit) => unit.kind === "money")).toEqual([
      {
        text: "1.068,00",
        where: 'div "1.068,00"',
        inShell: false,
        kind: "money",
      },
    ]);
    expect(result.controls.map(({ label }) => label)).toEqual(["Kaydet"]);
  });

  test("should know a statement by its running balance, said in words in every row", () => {
    const statement = (cells: string[], head = "Bakiye") =>
      inspect(`
        <p>Bakiye</p>
        <table>
          <thead><tr><th>Tarih</th><th>Tutar</th><th>${head}</th></tr></thead>
          <tbody>
            ${cells
              .map(
                (cell) =>
                  `<tr><td>22.12.2026</td><td data-qa-kind="money">-50,00 TL</td><td title="${cell}">${cell}</td></tr>`
              )
              .join("")}
            <tr><td colspan="3">Daha fazla göster</td></tr>
          </tbody>
        </table>`)
        .texts.filter(({ isStatement }) => isStatement)
        .map(({ text }) => text);
    const said = ["1.200,00 TL borçlu", "50,00 TL alacaklı", "–"];
    expect(statement(said)).toEqual(
      expect.arrayContaining(["Bakiye", "-50,00 TL", ...said])
    );
    // The word outside the table is no statement's.
    expect(statement(said).filter((text) => text === "Bakiye")).toHaveLength(1);
    // A bare or signed balance in one row, another heading or no row at all: a table as any other.
    expect(statement([...said, "-50,00 TL"])).toEqual([]);
    expect(statement(said, "Kalan")).toEqual([]);
    expect(statement([])).toEqual([]);
    expect(
      inspect("<table><tbody><tr><td>Bakiye</td></tr></tbody></table>").texts
    ).toEqual([expect.not.objectContaining({ isStatement: true })]);
  });

  test("should know an account's statement before its first movement", () => {
    const empty = (heads: string[], body: string) =>
      inspect(`<table>
          <thead><tr>${heads.map((head) => `<th>${head}</th>`).join("")}</tr></thead>
          <tbody>${body}</tbody>
        </table>`)
        .texts.filter(({ isStatement }) => isStatement)
        .map(({ text }) => text);
    const none = '<tr><td colspan="4">Henüz hareket yok.</td></tr>';
    const heads = ["Tarih", "Tutar", "Ödenen", "Bakiye"];
    expect(empty(heads, none)).toContain("Bakiye");
    expect(empty(["Tarih", "Ödenen", "Alacak", "Bakiye"], none)).toContain(
      "Bakiye"
    );
    // A list of names with a balance is no statement, empty or not.
    expect(empty(["Ad", "Telefon", "Bakiye"], none)).toEqual([]);
    expect(empty(["Tarih", "Tutar", "Bakiye"], none)).toEqual([]);
    // One movement with a bare balance is read as before.
    expect(
      empty(
        heads,
        "<tr><td>02.01.2027</td><td>50,00 TL</td><td></td><td>50,00 TL</td></tr>"
      )
    ).toEqual([]);
  });

  test("should know what is left of the money by its own row: what came less what went", () => {
    const report = (
      rows: string[][],
      heads = ["Gün", "Tutar", "Çıkan", "Net"]
    ) =>
      inspect(`
        <div role="grid">
          <div role="row">${heads.map((head) => `<span role="columnheader">${head}</span>`).join("")}</div>
          ${rows
            .map(
              (cells) =>
                `<div role="row">${cells.map((cell) => `<span role="gridcell"><span data-qa-kind="money">${cell}</span></span>`).join("")}</div>`
            )
            .join("")}
        </div>`)
        .texts.filter(({ isNet }) => isNet)
        .map(({ text }) => text);
    const day = "31.12.2026";
    expect(
      report([
        [day, "4.000,00 TL", "5.000,00 TL", "-1.000,00 TL"],
        [day, "–", "250,50 TL", "−250,50 TL"],
        [day, "1.260,00 TL", "–", "1.260,00 TL"],
      ])
    ).toEqual(["-1.000,00 TL", "−250,50 TL", "1.260,00 TL"]);
    // A sum that does not come out, and a sign in another column, stay findings.
    expect(report([[day, "4.000,00 TL", "5.000,00 TL", "-900,00 TL"]])).toEqual(
      []
    );
    expect(
      report([[day, "-4.000,00 TL", "1.000,00 TL", "-5.000,00 TL"]])
    ).toEqual(["-5.000,00 TL"]);
    // Without what came and what went beside it, or under another name, nobody can tell.
    expect(
      report([[day, "5.000,00 TL", "-1.000,00 TL"]], ["Gün", "Çıkan", "Net"])
    ).toEqual([]);
    expect(
      report(
        [[day, "4.000,00 TL", "5.000,00 TL", "-1.000,00 TL"]],
        ["Gün", "Tutar", "Çıkan", "Kalan"]
      )
    ).toEqual([]);
    expect(report([[day, "bir", "iki", "-1.000,00 TL"]])).toEqual([]);
  });

  test("should know it in the totals under a report too", () => {
    const totals = (net: string) =>
      inspect(`
        <span class="hd-report__totals"><span>Toplamlar</span>
          <span>Tutar: <strong>400,00 TL</strong></span>
          <span>Çıkan: <strong>5.000,00 TL</strong></span>
          <span>Net: <strong>${net}</strong></span>
        </span>`)
        .texts.filter(({ isNet }) => isNet)
        .map(({ text }) => text);
    expect(totals("-4.600,00 TL")).toContain("-4.600,00 TL");
    expect(totals("-4.500,00 TL")).toEqual([]);
  });

  test("should say which text is a field's own label", () => {
    const result = inspect(
      `<label for="n">200 TL</label><input id="n" /><p>200 TL</p>`
    );
    expect(result.texts.map(({ kind }) => kind)).toEqual(["label", undefined]);
  });

  test("should read toggles' states, click a hidden native input by its label, and pair radios", () => {
    document.body.innerHTML = `
      <label data-testid="l1"><input type="checkbox" id="c1" checked style="clip: rect(0px, 0px, 0px, 0px)" /> Lastik oteli</label>
      <label hidden><input type="checkbox" style="display: none" /> Gizli etiket</label>
      <input type="checkbox" style="display: none" aria-label="Etiketsiz" />
      <button role="switch" aria-checked="false">Hatırlatma</button>
      <span role="checkbox">Kutu</span>
      <button aria-pressed="true">Kalın</button>
      <form><input type="radio" name="p" checked aria-label="A4" /><input type="radio" name="p" aria-label="A5" /></form>
      <input type="radio" aria-label="Adsız" />
      <div role="radiogroup"><span role="radio" aria-checked="true">Gün</span><span role="radio" aria-checked="false">Hafta</span></div>
      <div role="radiogroup"><span role="radio" aria-checked="false">Tek</span></div>
      <span role="menuitemradio" aria-checked="false">Yalnız</span>
    `;
    const result = inspectPage({
      ...OPTIONS,
      controls:
        'button, input[type="checkbox"], input[type="radio"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitemradio"]',
    });
    expect(result.controls).toEqual([
      {
        key: "input|Lastik oteli|0",
        label: "Lastik oteli",
        inShell: false,
        state: "true",
      },
      {
        key: "switch|Hatırlatma|0",
        label: "Hatırlatma",
        inShell: false,
        state: "false",
      },
      { key: "checkbox|Kutu|0", label: "Kutu", inShell: false, state: "false" },
      { key: "button|Kalın|0", label: "Kalın", inShell: false, state: "true" },
      {
        key: "input|A4|0",
        label: "A4",
        inShell: false,
        state: "true",
        passive: true,
      },
      {
        key: "input|A5|0",
        label: "A5",
        inShell: false,
        state: "false",
        restoreKey: "input|A4|0",
      },
      {
        key: "input|Adsız|0",
        label: "Adsız",
        inShell: false,
        state: "false",
        passive: true,
      },
      {
        key: "radio|Gün|0",
        label: "Gün",
        inShell: false,
        state: "true",
        passive: true,
      },
      {
        key: "radio|Hafta|0",
        label: "Hafta",
        inShell: false,
        state: "false",
        restoreKey: "radio|Gün|0",
      },
      {
        key: "radio|Tek|0",
        label: "Tek",
        inShell: false,
        state: "false",
        passive: true,
      },
      {
        key: "menuitemradio|Yalnız|0",
        label: "Yalnız",
        inShell: false,
        state: "false",
        passive: true,
      },
    ]);
    expect(
      document
        .querySelector('[data-qa-control="0"]')
        ?.getAttribute("data-testid")
    ).toBe("l1");
  });

  test("should read the visible heading and the current menu item", () => {
    const result = inspect(`
      <nav><a href="#/a">Bugün</a><a href="#/b" aria-current="page">Stok</a></nav>
      <h1 hidden>Eski</h1><h1>Stok</h1>
    `);
    expect(result.heading).toBe("Stok");
    expect(result.activeNav).toBe("Stok");
    expect(result.marked).toEqual(["Stok"]);
    expect(
      inspect("<nav><a href='#/a' aria-current='true' hidden>X</a></nav>")
        .activeNav
    ).toBe("");
  });

  test("should list sections marked current and selected tabs, visible ones only", () => {
    const result = inspect(`
      <ul><li aria-current="true">Lisans</li><li>Firma</li></ul>
      <h2>Lisans</h2>
      <span role="tab" aria-selected="true">Açık 3</span><span role="tab">Kapalı</span>
      <span role="tab" aria-selected="true" hidden>Gizli</span>
    `);
    expect(result.marked).toEqual(["Lisans", "Açık 3"]);
  });

  test("should take the crumb's current step for the page's name, whatever its heading says (3.20.2)", () => {
    const crumb = (attributes = "") => `
      <div data-crumb><button>İş emirleri</button><span aria-current="page" ${attributes}>IE000039</span></div>
      <h1>34 ABC 123 · Renault Clio</h1>`;
    expect(inspect(crumb()).marked).toEqual(["IE000039"]);
    expect(inspect(crumb("hidden")).marked).toEqual([]);
    // Outside the crumb a mark still needs its heading.
    expect(
      inspect(`<span aria-current="page">IE000039</span><h1>34 ABC 123</h1>`)
        .marked
    ).toEqual([]);
  });

  test("should drop a marked section whose heading is scrolled away or below the window (2.6)", () => {
    const list = `<ul><li aria-current="true">Lisans</li></ul>`;
    // The card sits under the pane's visible part: marked, but the user sees Firma.
    expect(
      inspect(`${list}
        <div style="overflow-y: auto" data-box="0 100 1000 600">
          <h2 data-box="0 120 400 24">Firma</h2>
          <h2 data-box="0 870 400 24">Lisans</h2>
        </div>`).marked
    ).toEqual([]);
    expect(
      inspect(`${list}<h2 data-box="0 900 400 24">Lisans</h2>`).marked
    ).toEqual([]);
    expect(inspect(list).marked).toEqual([]);
    // Scrolled past: above the pane, or above the window.
    expect(
      inspect(`${list}
        <div style="overflow-y: auto" data-box="0 100 1000 600">
          <h2 data-box="0 60 400 24">Lisans</h2>
        </div>`).marked
    ).toEqual([]);
    expect(
      inspect(`${list}<h2 data-box="0 -40 400 24">Lisans</h2>`).marked
    ).toEqual([]);
    // Scrolled to it: the card's heading is inside the pane.
    expect(
      inspect(`${list}
        <div style="overflow-y: auto" data-box="0 100 1000 600">
          <section><h2 data-box="0 120 400 24">Lisans</h2></section>
        </div>`).marked
    ).toEqual(["Lisans"]);
  });

  test("should prefer the level-1 heading and give an empty one without any", () => {
    expect(
      inspect('<h3>Üç</h3><div role="heading" aria-level="1">Bir</div>').heading
    ).toBe("Bir");
    expect(inspect("<p>yok</p>").heading).toBe("");
  });

  test("should count the primaries of the page outside dialogs", () => {
    const result = inspect(`
      <button class="primary">Kaydet</button><button class="primary" style="display:none">Gizli</button>
      <button class="primary" data-testid="x">Gönder</button>
      <dialog><button class="primary">Diyalogda</button></dialog>
    `);
    expect(result.primaries).toEqual([
      'button "Kaydet"',
      'button[data-testid=x] "Gönder"',
    ]);
  });

  test("should count only the open dialog's primaries and controls while one is open", () => {
    const result = inspect(`
      <button class="primary">Sayfada</button><button>Arkada</button>
      <div role="dialog"><button class="primary">Kaydet</button><button>Vazgeç</button></div>
    `);
    expect(result.hasDialog).toBe(true);
    expect(result.primaries).toEqual(['button "Kaydet"']);
    expect(result.controls.map(({ label }) => label)).toEqual([
      "Kaydet",
      "Vazgeç",
    ]);
  });

  test("should key the enabled controls by role, label and position, and retag them each time", () => {
    document.body.innerHTML = '<p data-qa-control="7">eski</p>';
    const result = inspectPage(OPTIONS);
    expect(document.querySelector("[data-qa-control]")).toBeNull();
    expect(result.controls).toEqual([]);
    const next = inspect(`
      <nav><a href="#/a" aria-current="page">Bugün</a><a href="#/b">Stok</a></nav>
      <button>Sil</button><button>Sil</button><button disabled>Pasif</button>
      <button aria-disabled="true">Pasif 2</button><span role="tab" aria-selected="true">Seçili</span><span role="radio" aria-checked="true">Seçenek</span>
      <button aria-label="Kapat">×</button><button title="Yalnız ipucu"></button><dialog><button>İçeride</button></dialog>
    `);
    expect(next.controls).toEqual([
      { key: "a|Stok|0", label: "Stok", inShell: true },
      { key: "button|Sil|0", label: "Sil", inShell: false },
      { key: "button|Sil|1", label: "Sil", inShell: false },
      { key: "button|Kapat|0", label: "Kapat", inShell: false },
      { key: "button|Yalnız ipucu|0", label: "Yalnız ipucu", inShell: false },
    ]);
    expect(document.querySelectorAll("[data-qa-control]")).toHaveLength(5);
  });

  test("should find a screen whose data did not load, not an alert that says something else", () => {
    document.body.innerHTML = `
      <div role="alert"><p>Penisilin alerjisi</p></div>
      <div class="hd-pattern-state"><p>Kayıt yok</p></div>
      <div class="hd-pattern-state" role="alert">
        <p>Bu işlem bu programda yok.</p><button>Yeniden dene</button>
      </div>
    `;
    expect(inspectPage(OPTIONS).layout).toEqual([
      {
        rule: "error.load",
        target: expect.stringContaining("Bu işlem bu programda yok.") as string,
        detail: "Bu işlem bu programda yok.",
      },
    ]);
  });

  test("should mark a card that starts a guided tour (3.20)", () => {
    document.body.innerHTML = `
      <button data-qa-tour="stock">Stoğu tutun</button><button>Stok</button>
    `;
    expect(
      inspectPage(OPTIONS).controls.map(({ startsTour }) => startsTour)
    ).toEqual([true, undefined]);
  });

  test("should mark what the rows of a table repeat (3.28)", () => {
    const row = (name: string, act: string): string =>
      `<tr><td><button>${name}</button></td><td><button>${act}</button></td></tr>`;
    document.body.innerHTML = `
      <button>Yeni</button>
      <table><tbody>
        ${row("Ali", "Sil")}${row("Ayşe", "Sil")}${row("Can", "Geri al")}
        ${row("Ece", "Sil")}${row("Efe", "Sil")}${row("Nil", "Sil")}${row("Ufuk", "Sil")}
      </tbody></table>
      <div role="grid"><div role="row"><button>Satırda</button></div></div>
    `;
    const kept = inspectPage(OPTIONS)
      .controls.filter(({ repeated }) => repeated !== true)
      .map(({ label }) => label);
    // Five names, each act once, and the whole last row.
    expect(kept).toEqual([
      "Yeni",
      "Ali",
      "Sil",
      "Ayşe",
      "Can",
      "Geri al",
      "Ece",
      "Efe",
      "Ufuk",
      "Sil",
      "Satırda",
    ]);
  });

  test("should mark the button that closes a tab of the strip (3.27.4)", () => {
    document.body.innerHTML = `
      <button>Bugün</button><button class="hd-tab-strip__close" aria-label="Bugün sekmesini kapat">×</button>
    `;
    expect(
      inspectPage(OPTIONS).controls.map(({ closesTab }) => closesTab)
    ).toEqual([undefined, true]);
  });

  test("should mark the tabs of the strip that share a name, all but the first (3.28.4)", () => {
    const tab = (name: string): string => `
      <li class="hd-tab-strip__tab">
        <button class="hd-tab-strip__name">${name}</button>
        <button class="hd-tab-strip__close" aria-label="${name} sekmesini kapat">×</button>
      </li>`;
    document.body.innerHTML = `
      <nav><ul>${tab("Emre Çelik · Muayene")}${tab("Hastalar")}${tab("Emre Çelik · Muayene")}</ul></nav>
      <button>Sil</button><button>Sil</button>
    `;
    expect(
      inspectPage(OPTIONS).controls.map(({ label, repeated }) => [
        label,
        repeated,
      ])
    ).toEqual([
      ["Emre Çelik · Muayene", undefined],
      ["Emre Çelik · Muayene sekmesini kapat", undefined],
      ["Hastalar", undefined],
      ["Hastalar sekmesini kapat", undefined],
      ["Emre Çelik · Muayene", true],
      ["Emre Çelik · Muayene sekmesini kapat", true],
      // Two buttons of a page may do two things: only the strip's are the same.
      ["Sil", undefined],
      ["Sil", undefined],
    ]);
  });

  test("should mark the buttons of a notice, not those of an alert drawn in the page", () => {
    document.body.innerHTML = `
      <div role="alert"><button>Hepsine ver</button></div>
      <div role="region" aria-live="polite" aria-label="Bildirimler">
        <button>Yığın</button>
        <div role="status">Kaydedildi. <button>Geri al</button></div>
        <div role="alert">Olmadı. <button>Kapat</button></div>
      </div>
    `;
    expect(
      inspectPage(OPTIONS).controls.map(({ inNotice, label }) => [
        label,
        inNotice,
      ])
    ).toEqual([
      ["Hepsine ver", undefined],
      ["Yığın", undefined],
      ["Geri al", true],
      ["Kapat", true],
    ]);
  });

  test("should run from its own source, as Playwright sends it", () => {
    document.body.innerHTML = "<nav><a href='#/a'>Bugün</a></nav>";

    const copy = new Function(
      `return (${inspectPage.toString()})`
    )() as typeof inspectPage;
    expect(copy(OPTIONS).menu).toEqual([{ label: "Bugün", index: 0 }]);
  });
});

describe("inspectPage: a paper's preview", () => {
  test("should hand over what the paper shows, a line each, without its styles", () => {
    const html =
      "<style>p{}</style><p>Ali</p><p>+905321112233</p><p> </p><a href='https://wa.me/1'>Yaz</a>";
    const { texts } = inspect(
      `<iframe srcdoc="${html}"></iframe><iframe title="Harita"></iframe>`
    );
    expect(texts.filter(({ kind }) => kind === "paper")).toEqual([
      expect.objectContaining({ text: "Ali\n+905321112233\nYaz" }),
    ]);
  });
});
