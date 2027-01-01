import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectTours from "../lib/probes/inspect-tours";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("inspectTours (3.4)", () => {
  test("should list the tours a help panel offers", () => {
    document.body.innerHTML = `
      <button data-qa-tour="general"> Programı
        tanıyın </button>
      <button data-qa-tour="intake"></button>
      <button data-qa-tour="named" data-qa-tour-title="Araç kabul">Araç kabul Dört adım.</button>`;
    expect(inspectTours("list")).toEqual([
      { id: "general", title: "Programı tanıyın" },
      { id: "intake", title: "" },
      { id: "named", title: "Araç kabul" },
    ]);
  });

  test("should read the open tour's step and the steps it passed over", () => {
    expect(inspectTours("state")).toBeNull();
    document.body.innerHTML = `<div data-ui-tour data-tour-step="b" data-tour-missing="a c"></div>`;
    expect(inspectTours("state")).toEqual({
      step: "b",
      missing: ["a", "c"],
      blocked: null,
      motion: null,
      menuItem: null,
    });
    document.body.innerHTML = `<div data-ui-tour></div>`;
    expect(inspectTours("state")).toEqual({
      step: "",
      missing: [],
      blocked: null,
      motion: null,
      menuItem: null,
    });
  });

  // 3.5: the step's animation — its kind, its drawing and whether a loop runs.
  test("should read the step's animation and whether it moves", () => {
    document.body.innerHTML = `<div data-ui-tour data-tour-step="a"><svg data-tour-motion="drag"><g></g></svg></div>`;
    const svg = document.querySelector("svg") as SVGSVGElement;
    const motion = () => (inspectTours("state") as { motion: unknown }).motion;
    // No Web Animations (jsdom): taken as moving.
    expect(motion()).toEqual({
      variant: "drag",
      drawing: "<g></g>",
      isMoving: true,
    });
    svg.getAnimations = vi.fn(() => []);
    expect(motion()).toMatchObject({ isMoving: false });
    svg.getAnimations = vi.fn(() => [{} as Animation]);
    expect(motion()).toMatchObject({ isMoving: true });
    svg.getAnimations = vi.fn(() => []);
    window.matchMedia = vi.fn(
      (query: string) =>
        ({ matches: query.includes("reduce") }) as MediaQueryList
    );
    expect(motion()).toMatchObject({ isMoving: true });
    window.matchMedia = vi.fn(() => ({ matches: false }) as MediaQueryList);
    expect(motion()).toMatchObject({ isMoving: false });
    Reflect.deleteProperty(window, "matchMedia");
  });

  // 3.13: what the spotlight shows is what the user would press.
  test("should tell a target that is switched off or covered", () => {
    const tour = (frame: string): string =>
      `<div data-ui-tour data-tour-step="a"><div id="frame" aria-hidden="true" style="${frame}"></div></div>`;
    const FRAME = "top: 92px; left: 92px; width: 116px; height: 56px";
    const show = (page: string, under: string | null, frame = FRAME) => {
      document.body.innerHTML = `${page}${tour(frame)}`;
      document.elementsFromPoint = () =>
        [
          document.querySelector("#frame"),
          under === null ? null : document.querySelector(under),
        ].filter((element) => element !== null);
      return (inspectTours("state") as { blocked: unknown }).blocked;
    };
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return this.matches("button, .area")
          ? new DOMRect(100, 100, 100, 40)
          : new DOMRect(0, 0, 1000, 700);
      }
    );
    const label = "<span>Yeni</span>";
    expect(show(`<button>${label}</button>`, "span")).toBeNull();
    expect(show(`<div class="area">${label}</div>`, "span")).toBeNull();
    expect(show(`<button disabled>${label}</button>`, "span")).toBe("disabled");
    expect(show(`<button aria-disabled="true">${label}</button>`, "span")).toBe(
      "disabled"
    );
    expect(show(`<button></button><p>Bildirim</p>`, "p")).toBe("covered");
    expect(show("<button></button>", null)).toBe("covered");
    // A card without a target has nothing to press; one wholly outside the window is seen by nobody.
    expect(show("<button></button>", null, "")).toBeNull();
    for (const [side, far] of [
      ["top", "-900px"],
      ["left", "-900px"],
      ["top", "9000px"],
      ["left", "9000px"],
    ] as const)
      expect(
        show(
          "<button></button>",
          null,
          FRAME.replace(new RegExp(`${side}: \\d+px`), `${side}: ${far}`)
        )
      ).toBe("hidden");
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "elementsFromPoint");
  });

  // 3.28.5: of a card longer than its page the middle may lie under the figures bar, or off the screen.
  describe("a target that is seen in part", () => {
    /** A page that scrolls (0–600) over a bar (600–700); the window is 1000 × 700. */
    const blockedAt = (
      card: DOMRect,
      {
        look = "overflow: auto",
        height = 2000,
        width = 1000,
        over = "",
        layer = "",
        attributes = "",
      } = {}
    ): unknown => {
      document.body.innerHTML = `
        <div id="page" style="${look}"><div style="${layer}"><section id="card" data-ui-tour-target ${attributes}><p id="text"></p></section></div></div>
        <footer id="bar"></footer><aside id="over"></aside>
        <div data-ui-tour data-tour-step="a"><div id="frame" aria-hidden="true" style="top: 1px; left: 1px; width: 9px; height: 9px"></div></div>`;
      const at = (id: string): HTMLElement =>
        document.getElementById(id) as HTMLElement;
      const page = at("page");
      page.getBoundingClientRect = () => new DOMRect(0, 0, 1000, 600);
      for (const [name, value] of Object.entries({
        clientHeight: 600,
        clientWidth: 1000,
        scrollHeight: height,
        scrollWidth: width,
      }))
        Object.defineProperty(page, name, { value });
      at("card").getBoundingClientRect = () => card;
      const isIn = (box: DOMRect, x: number, y: number): boolean =>
        x >= box.left && x < box.right && y >= box.top && y < box.bottom;
      document.elementsFromPoint = (x, y) =>
        [
          at("frame"),
          over !== "" && y < Number(over) ? at("over") : null,
          y >= 600 && layer === "" ? at("bar") : null,
          isIn(card, x, y) ? at("text") : null,
        ].filter((element) => element !== null);
      return (inspectTours("state") as { blocked: unknown }).blocked;
    };

    beforeEach(() => {
      vi.stubGlobal("innerWidth", 1000);
      vi.stubGlobal("innerHeight", 700);
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      Reflect.deleteProperty(document, "elementsFromPoint");
    });

    test("should press the middle of the part that is seen", () => {
      // Its own middle: under the bar; past the window; over it.
      expect(blockedAt(new DOMRect(20, 100, 900, 1050))).toBeNull();
      expect(blockedAt(new DOMRect(20, 100, 900, 3000))).toBeNull();
      expect(blockedAt(new DOMRect(20, -2000, 900, 2300))).toBeNull();
      expect(
        blockedAt(new DOMRect(900, 100, 900, 50), { width: 2000 })
      ).toBeNull();
    });

    test("should still say what lies over that part, or that it is switched off", () => {
      const tall = new DOMRect(20, 100, 900, 3000);
      expect(blockedAt(tall, { over: "500" })).toBe("covered");
      expect(blockedAt(tall, { attributes: 'aria-disabled="true"' })).toBe(
        "disabled"
      );
    });

    test("should find a target of which nothing is seen", () => {
      expect(blockedAt(new DOMRect(20, 610, 900, 50))).toBe("hidden");
      expect(blockedAt(new DOMRect(20, 900, 900, 50))).toBe("hidden");
      expect(blockedAt(new DOMRect(20, -90, 900, 50))).toBe("hidden");
      expect(blockedAt(new DOMRect(1200, 90, 90, 50), { width: 2000 })).toBe(
        "hidden"
      );
    });

    test("should leave out a box that scrolls nothing, and one behind a fixed layer", () => {
      const low = new DOMRect(20, 590, 900, 100);
      expect(blockedAt(low, { height: 600 })).toBe("covered");
      expect(blockedAt(low, { look: "" })).toBe("covered");
      expect(
        blockedAt(new DOMRect(20, 610, 90, 50), { layer: "position: fixed" })
      ).toBeNull();
    });
  });

  // 3.21: the general tour shows every item of the left menu.
  test("should read the left menu, and which of its items a step shows", () => {
    const page = (marked: string): void => {
      document.body.innerHTML = `
        <aside><nav>
          <a href="#today" id="today"><span title="Bugün">Bugün</span><span>3</span></a>
          <button aria-label="Yardım" id="help"></button>
          <a href="#stock"> Parça
            ve stok</a>
          <ul hidden><li><a href="#old">Kapalı grup</a></li></ul>
        </nav></aside>
        <header><nav><a href="#crumb">Sayfa yolu</a></nav></header>
        <main><nav><a href="#firm" id="firm">Firma</a></nav><p id="text"></p></main>
        <dialog open><nav><a href="#topic">Konu</a></nav></dialog>
        <div data-ui-tour data-tour-step="a"></div>`;
      document.querySelector(marked)?.setAttribute("data-ui-tour-target", "");
    };
    const shown = (marked: string): unknown => {
      page(marked);
      return (inspectTours("state") as { menuItem: unknown }).menuItem;
    };
    page("#none");
    expect(inspectTours("menu")).toEqual(["Bugün", "Yardım", "Parça ve stok"]);
    expect(shown("#today")).toBe("Bugün");
    expect(shown("#help")).toBe("Yardım");
    for (const other of ["#none", "#firm", "#text", "aside nav"])
      expect(shown(other)).toBeNull();

    // A menu that is not drawn (a narrow window) has nothing to show.
    Element.prototype.checkVisibility = () => false;
    expect(inspectTours("menu")).toEqual([]);
    Reflect.deleteProperty(Element.prototype, "checkVisibility");
  });

  test("should tell the menu item by the spotlight's box where ui does not mark it", () => {
    document.body.innerHTML = `<nav><a href="#a" id="a">Raporlar</a></nav>
      <div data-ui-tour data-tour-step="a"><div aria-hidden="true" style="top: 92px; left: 92px; width: 116px; height: 56px"></div></div>`;
    const item = document.querySelector("#a") as HTMLElement;
    item.getBoundingClientRect = () => new DOMRect(100, 100, 100, 40);
    document.elementsFromPoint = () => [item];
    expect(inspectTours("state")).toMatchObject({
      blocked: null,
      menuItem: "Raporlar",
    });
    Reflect.deleteProperty(document, "elementsFromPoint");
  });
});
