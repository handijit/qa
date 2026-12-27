import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectLook from "../lib/probes/inspect-look";

// jsdom has no layout: an element's box is `data-box="left width"` (100 px high), a scrolled one's
// content is `data-scroll="width"`, and its text is drawn in `data-ink`, else in its box.
const boxOf = (element: Element, name = "data-box") => {
  const [left = 0, width = 100] = (element.getAttribute(name) ?? "")
    .split(" ")
    .filter(Boolean)
    .map(Number);
  return { left, width, right: left + width, top: 0, bottom: 100, height: 100 };
};

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return boxOf(this) as DOMRect;
    }
  );
  vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(
    function (this: Element) {
      return boxOf(this).width;
    }
  );
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(
    function (this: Element) {
      return Number(this.getAttribute("data-scroll") ?? boxOf(this).width);
    }
  );
  Range.prototype.getClientRects = function (this: Range): DOMRectList {
    const parent = this.startContainer.parentElement as Element;
    return [
      boxOf(parent, parent.hasAttribute("data-ink") ? "data-ink" : "data-box"),
    ] as unknown as DOMRectList;
  };
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const inspect = (html: string) => {
  document.body.innerHTML = html;
  return inspectLook({ content: "main" });
};

describe("inspectLook: a pane that slides sideways", () => {
  test("should name what reaches furthest out of the content", () => {
    expect(
      inspect(`<main data-box="0 500" data-scroll="620">
        <p data-box="0 400">Sığan</p>
        <div data-box="0 620"><button data-box="560 60">Kaydet</button></div>
      </main>`)
    ).toEqual([
      {
        rule: "overflow.content",
        target: 'button "Kaydet"',
        detail: "620px / 500px",
      },
    ]);
  });

  test("should leave a table that slides in its own frame alone", () => {
    expect(
      inspect(`<main data-box="0 500">
        <div style="overflow:auto" data-box="0 500" data-scroll="900"><table data-box="0 900"></table></div>
      </main>`)
    ).toEqual([]);
  });

  test("should name a box without text by its tag", () => {
    const [issue] = inspect(
      '<main data-box="0 500" data-scroll="620"><i data-box="0 620"></i></main>'
    );
    expect(issue?.target).toBe("i");
  });

  test("should not name what an inner frame holds", () => {
    const [issue] = inspect(`<main data-box="0 500" data-scroll="620">
      <div style="overflow:auto" data-box="0 500"><i data-box="0 900">Uzun</i></div>
      <b data-box="0 620">Geniş</b>
    </main>`);
    expect(issue?.target).toBe('b "Geniş"');
  });

  test("should read an open dialog alone, but not its table's frame", () => {
    const dialog = (inner: string) =>
      inspect(
        `<main data-box="0 500" data-scroll="620"></main><div role="dialog" data-box="0 400">${inner}</div>`
      );
    expect(
      dialog(
        '<div style="overflow:auto" data-box="0 400" data-scroll="700"><table data-box="0 700"></table></div>'
      )
    ).toEqual([]);
    expect(
      dialog(
        '<div style="overflow:auto" data-box="0 400" data-scroll="450"><p data-box="0 450">Not</p></div>'
      )
    ).toEqual([
      { rule: "overflow.content", target: 'p "Not"', detail: "450px / 400px" },
    ]);
  });
});

describe("inspectLook: faint text", () => {
  const on = (ground: string, text: string) =>
    inspect(`<div style="background-color:${ground}">${text}</div>`);

  test("should count the texts of one colour on one ground once", () => {
    expect(
      on(
        "rgb(255, 255, 255)",
        '<p style="color:rgb(160, 160, 160)">Bir</p><p style="color:rgb(160, 160, 160)">İki</p>'
      )
    ).toEqual([
      {
        rule: "contrast.text",
        target: 'p "Bir" | p "İki"',
        detail: "2,6:1, en az 4,5:1; 2 yerde",
      },
    ]);
  });

  test("should leave a text the browser does not draw, as in a closed details", () => {
    const page = '<p style="color:rgb(160, 160, 160)">Kesin</p>';
    // jsdom has no `checkVisibility`: the browser's answer is given here.
    for (const isDrawn of [true, false]) {
      Element.prototype.checkVisibility = () => isDrawn;
      const issues = on("rgb(255, 255, 255)", page);
      Reflect.deleteProperty(Element.prototype, "checkVisibility");
      expect(issues).toHaveLength(isDrawn ? 1 : 0);
    }
  });

  test.each([
    ["a readable text", '<p style="color:rgb(90, 90, 90)">Yazı</p>'],
    [
      "a large one",
      '<h1 style="color:rgb(130, 130, 130);font-size:30px">Yazı</h1>',
    ],
    [
      "a large bold one",
      '<h2 style="color:rgb(130, 130, 130);font-size:19px;font-weight:700">Yazı</h2>',
    ],
    [
      "a disabled control",
      '<button disabled style="color:rgb(200, 200, 200)">Yazı</button>',
    ],
    [
      "a disabled field's label",
      '<label style="color:rgb(200, 200, 200)">Yazı<input disabled></label>',
    ],
    [
      "a text on a picture",
      '<p style="color:rgb(200, 200, 200);background-image:url(a.png)">Yazı</p>',
    ],
    [
      "a ground of an unknown colour",
      '<p style="color:rgb(200, 200, 200);background-color:oklab(0.5 0 0)">Yazı</p>',
    ],
    ["a hidden one", '<p style="color:white;display:none">Yazı</p>'],
  ])("should let %s be", (_, text) => {
    expect(on("rgb(255, 255, 255)", text)).toEqual([]);
  });

  test("should mix see-through layers and the text's own opacity", () => {
    // White at 90 % on black is a light ground: grey 200 is faint on it.
    expect(
      on(
        "rgb(0, 0, 0)",
        '<div style="background-color:rgba(255, 255, 255, 0.9)"><p style="color:rgb(200, 200, 200)">Yazı</p></div>'
      )
    ).toHaveLength(1);
    expect(
      on(
        "rgb(255, 255, 255)",
        '<p style="color:rgb(0, 0, 0);opacity:0.3">Yazı</p>'
      )
    ).toHaveLength(1);
  });

  test("should not judge a text without a ground", () => {
    expect(inspect('<p style="color:rgb(255, 255, 255)">Yazı</p>')).toEqual([]);
  });
});

describe("inspectLook: colours as a browser says them", () => {
  /** A white page whose text has this computed colour. */
  const inked = (computed: string) => {
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      const style = real(element);
      return new Proxy(style, {
        get: (target, key) => {
          if (key === "color" && element.matches("p")) return computed;
          if (key === "backgroundColor" && element.matches("p")) return "";
          if (key === "opacity") return "";
          const value: unknown = Reflect.get(target, key);
          return typeof value === "function"
            ? (value.bind(target) as unknown)
            : value;
        },
      });
    });
    return inspect(
      '<div style="background-color:rgb(255, 255, 255)"><p>Yazı</p></div>'
    );
  };

  test.each([
    ["color(srgb 0.8 0.8 0.8)", 1],
    ["color(srgb 0 0 0)", 0],
    ["color(srgb 0 0 0 / 20%)", 1],
    ["currentcolor", 0],
  ])("should read %s", (colour, count) => {
    expect(inked(colour)).toHaveLength(count);
  });
});

describe("inspectLook: a crooked column", () => {
  const table = (title: string, value: string) =>
    inspect(`<table><thead><tr><th data-ink="${title}">Tutar</th></tr></thead>
      <tbody><tr><td data-ink="0 0"></td></tr><tr><td data-ink="${value}">1.250,00 TL</td></tr></tbody></table>`);

  test("should name a title over values on the other side", () => {
    expect(table("10 40", "110 80")).toEqual([
      { rule: "layout.cell-alignment", target: '"Tutar"', detail: "1 sütun" },
    ]);
  });

  test.each([
    ["left", "10 40", "12 80"],
    ["right", "150 40", "110 80"],
    ["middle", "130 40", "110 80"],
  ])("should accept a shared %s", (_, title, value) => {
    expect(table(title, value)).toEqual([]);
  });

  test("should take a badge's frame for the value's edge", () => {
    expect(
      inspect(`<table><thead><tr><th data-ink="100 40">Durum</th></tr></thead>
        <tbody><tr><td data-box="90 200"><span data-box="100 90" data-ink="120 30">Açık</span></td></tr></tbody></table>`)
    ).toEqual([]);
  });

  test.each([
    ["a painted badge", "background-color: rgb(255, 240, 220)", []],
    [
      "a badge in a colour it cannot read",
      "background-color: oklch(0.9 0.05 80)",
      [],
    ],
    [
      "a frame nobody sees",
      "",
      [{ rule: "layout.cell-alignment", target: '"Durum"', detail: "1 sütun" }],
    ],
  ])(
    "should look for %s inside an editable cell's button",
    (_, style, found) => {
      expect(
        inspect(`<table><thead><tr><th data-ink="100 40">Durum</th></tr></thead>
        <tbody><tr><td data-box="80 220"><button data-box="88 200"><span style="${style}" data-box="100 90" data-ink="120 30">Açık</span></button></td></tr></tbody></table>`)
      ).toEqual(found);
    }
  );

  test("should not judge letters that are drawn nowhere", () => {
    expect(table("0 0", "110 80")).toEqual([]);
  });

  test("should not judge an empty table or one without a head", () => {
    expect(
      inspect(
        "<table><thead><tr><th>Ad</th></tr></thead></table><table><tr><td>Ad</td></tr></table>"
      )
    ).toEqual([]);
  });
});
