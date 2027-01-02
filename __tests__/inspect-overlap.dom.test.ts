import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectOverlap from "../lib/probes/inspect-overlap";

// jsdom has no layout: an element's box is `data-box="left top width height"`, and its text is drawn
// in it (or in `data-ink`, when the text runs out of the element).
const boxOf = (element: Element, name = "data-box"): DOMRect => {
  const [left = 0, top = 0, width = 0, height = 0] = (
    element.getAttribute(name) ?? ""
  )
    .split(" ")
    .filter(Boolean)
    .map(Number);
  return new DOMRect(left, top, width, height);
};

class Rect {
  readonly right: number;
  readonly bottom: number;
  constructor(
    readonly left: number,
    readonly top: number,
    readonly width: number,
    readonly height: number
  ) {
    this.right = left + width;
    this.bottom = top + height;
  }
}

beforeEach(() => {
  vi.stubGlobal("DOMRect", Rect);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return boxOf(this);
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
  vi.unstubAllGlobals();
});

const inspect = (html: string) => {
  document.body.innerHTML = html;
  return inspectOverlap();
};

const UNDER = '<p data-box="0 0 200 20">Altta kalan yazı</p>';

describe("inspectOverlap: what is a finding", () => {
  // domain-treasury 3.1.2's day end: the blockers and the count in columns of 134px.
  test("should find a control that runs out of its narrow column over the next one", () => {
    expect(
      inspect(`
        <div style="display:grid">
          <div style="background-color:rgb(255, 240, 222)" data-box="61 185 134 366">
            <button data-box="118 365 90 34">Adisyonları aç</button>
          </div>
          <div>
            <label data-box="203 360 114 18">Sayılan tutar (TL)</label>
            <input aria-label="Sayılan tutar" data-box="203 383 176 40">
          </div>
        </div>`)
    ).toEqual([
      {
        rule: "layout.overlap",
        target:
          'button "Adisyonları aç" ↔ input "Sayılan tutar" | label "Sayılan tutar (TL)" ↔ button "Adisyonları aç"',
        detail: "2 çift; en büyüğü 5x16px",
      },
    ]);
  });

  test("should find text over text, in the flow or placed without a ground", () => {
    expect(
      inspect(`${UNDER}<p data-box="150 0 200 20">Üstte kalan yazı</p>`)
    ).toHaveLength(1);
    expect(
      inspect(
        `${UNDER}<p style="position:absolute" data-box="0 5 200 20">Üstte</p>`
      )
    ).toHaveLength(1);
    // A field without a name is told by its tag.
    expect(inspect(`${UNDER}<input data-box="0 5 200 20">`)[0]?.target).toBe(
      'p "Altta kalan yazı" ↔ input'
    );
    // A pair is told once, whatever number of lines it shares.
    expect(
      inspect(
        `<p data-box="0 0 90 20">a<b data-box="300 0 9 20">x</b>c</p><p data-box="0 0 90 20">b</p>`
      )[0]?.detail
    ).toBe("1 çift; en büyüğü 90x12px");
  });

  test("should read only the open dialog", () => {
    const page = `${UNDER}${UNDER}`;
    expect(inspect(page)).toHaveLength(1);
    expect(
      inspect(
        `${page}<div role="dialog"><p data-box="0 0 90 20">Soru</p></div>`
      )
    ).toEqual([]);
    expect(
      inspect(`${page}<div role="dialog" style="display:none"></div>`)
    ).toHaveLength(1);
  });
});

describe("inspectOverlap: what is meant", () => {
  test.each([
    ["nothing on the page", ""],
    [
      "neighbours, and lines that touch",
      `${UNDER}<p data-box="198 0 90 20">Yan</p><p data-box="0 18 200 20">Alt satır</p><p data-box="289 0 90 20">Bitişik</p>`,
    ],
    [
      "a control's own text",
      '<button data-box="0 0 90 30"><span data-box="5 5 80 20">Kaydet</span></button>',
    ],
    [
      "a menu, a sticky header and a badge on their own ground",
      `${UNDER}
       <div style="position:fixed;background-color:rgb(1, 2, 3)"><button data-box="0 0 90 20">Sil</button></div>
       <div style="background-image:linear-gradient(red, red)"><b style="position:sticky" data-box="0 0 90 20">Başlık</b></div>`,
    ],
    [
      "a unit or a button placed over a field",
      `<input aria-label="Tutar" data-box="0 0 200 40">
       <span style="position:absolute" data-box="170 10 20 20">TL</span>
       <button style="position:absolute" data-box="140 5 20 20">×</button>`,
    ],
    [
      "what is not drawn",
      `${UNDER}
       <p style="visibility:hidden" data-box="0 0 90 20">a</p>
       <p style="display:none" data-box="0 0 90 20">b</p>
       <p style="opacity:0" data-box="0 0 90 20">c</p>
       <p style="clip:rect(0px, 0px, 0px, 0px)" data-box="0 0 90 20">d</p>
       <p style="clip-path:inset(50%)" data-box="0 0 90 20">e</p>
       <p aria-hidden="true" data-box="0 0 90 20">f</p>
       <p data-qa-ignore data-box="0 0 90 20">g</p>
       <p data-box="0 0 90 20"> <!-- no text --> </p>`,
    ],
    [
      "what a scroller or a cut cell leaves out",
      `${UNDER}
       <div style="overflow-y:auto" data-box="0 40 200 100"><p data-box="0 0 90 20">Kaymış satır</p></div>
       <div style="overflow-x:hidden" data-box="300 0 50 20"><p data-box="300 0 50 20" data-ink="100 0 250 20">Kesik</p></div>`,
    ],
  ])("should leave %s alone", (_, html) => {
    expect(inspect(html)).toEqual([]);
  });
});

// app-kit's sticky foot of a form: its ground is drawn by `::before`, so the foot itself has none.
test("should read the ground a box under the content draws, where it covers the whole", () => {
  const html = `${UNDER}<footer style="position:sticky"><span data-box="0 5 200 20">Onaylayınca ay kilitlenir.</span></footer>`;
  const real = window.getComputedStyle.bind(window);
  const under = (css: Record<string, string>): number => {
    vi.spyOn(window, "getComputedStyle").mockImplementation(
      (element, pseudo) =>
        pseudo === "::before"
          ? ((element.matches("footer")
              ? css
              : { content: "none" }) as unknown as CSSStyleDeclaration)
          : real(element)
    );
    const found = inspect(html).length;
    vi.restoreAllMocks();
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return boxOf(this);
      }
    );
    return found;
  };
  const ground = {
    content: '""',
    position: "absolute",
    top: "0px",
    right: "0px",
    bottom: "0px",
    left: "0px",
    backgroundColor: "rgb(250, 251, 254)",
  };
  expect(under(ground)).toBe(0);
  expect(under({ ...ground, content: "none" })).toBe(1);
  expect(under({ ...ground, position: "static" })).toBe(1);
  // A line or a dot beside the text is no ground of it.
  expect(under({ ...ground, bottom: "28px" })).toBe(1);
  expect(under({ ...ground, backgroundColor: "rgba(0, 0, 0, 0)" })).toBe(1);
});
