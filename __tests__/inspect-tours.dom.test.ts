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
      motion: null,
    });
    document.body.innerHTML = `<div data-ui-tour></div>`;
    expect(inspectTours("state")).toEqual({
      step: "",
      missing: [],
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
});
