import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectFields from "../lib/probes/inspect-fields";

beforeEach(() => {
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    {},
  ] as unknown as DOMRectList);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("inspectFields (3.9, TASARIM §9)", () => {
  test("counts the date fields and reads the page's language", () => {
    document.body.innerHTML =
      '<input type="date" aria-label="Tarih" /><input type="time" aria-label="Saat" /><input type="checkbox" />';
    expect(inspectFields()).toMatchObject({
      language: navigator.language,
      dateFields: 2,
      ungrouped: [],
    });
  });

  test("finds a quantity of four digits or more without its thousands dot, never a code", () => {
    document.body.innerHTML = `
      <label for="km">Kilometre</label><input id="km" value="48250" />
      <input aria-label="Sayaç" placeholder="48250" />
      <span id="l">Adet</span><input aria-labelledby="l" value="12" />
      <input aria-label="Tutar" value="48.250" />
      <input aria-label="Onay kodu" value="123456" />
      <input aria-label="Model yılı" value="2019" />
      <input name="phone_no" value="05329000000" />
      <input data-qa-code value="99999" aria-label="Barkod" />
      <input type="checkbox" value="12345" />
      <input value="12345" />
      <input aria-labelledby="yok" value="5555" />`;
    expect(inspectFields().ungrouped).toEqual([
      { label: "Kilometre", text: "48250" },
      { label: "Sayaç", text: "48250" },
      { label: "", text: "12345" },
      { label: "", text: "5555" },
    ]);
  });

  test("skips what is not on screen", () => {
    document.body.innerHTML =
      '<input aria-label="Kilometre" value="48250" style="visibility:hidden" />';
    expect(inspectFields().ungrouped).toEqual([]);
    vi.spyOn(Element.prototype, "getClientRects").mockReturnValue(
      [] as unknown as DOMRectList
    );
    document.body.innerHTML = '<input aria-label="Kilometre" value="48250" />';
    expect(inspectFields().ungrouped).toEqual([]);
  });

  test("runs from its own source, as Playwright sends it", () => {
    const probe = new Function(
      `return (${inspectFields.toString()})`
    )() as typeof inspectFields;
    document.body.innerHTML = '<input aria-label="Kilometre" value="48250" />';
    expect(probe().ungrouped).toHaveLength(1);
  });
});
