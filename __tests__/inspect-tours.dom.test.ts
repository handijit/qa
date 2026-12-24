import { afterEach, describe, expect, test, vi } from "vitest";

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
    // A card without a target, and a target outside the window.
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
      ).toBeNull();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, "elementsFromPoint");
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
