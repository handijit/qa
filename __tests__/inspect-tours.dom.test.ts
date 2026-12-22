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
    });
    document.body.innerHTML = `<div data-ui-tour></div>`;
    expect(inspectTours("state")).toEqual({
      step: "",
      missing: [],
      blocked: null,
      motion: null,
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
});
