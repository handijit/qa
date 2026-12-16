import { afterEach, describe, expect, test } from "vitest";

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
    expect(inspectTours("state")).toEqual({ step: "b", missing: ["a", "c"] });
    document.body.innerHTML = `<div data-ui-tour></div>`;
    expect(inspectTours("state")).toEqual({ step: "", missing: [] });
  });
});
