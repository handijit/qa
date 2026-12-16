import { afterEach, describe, expect, test, vi } from "vitest";

import isShown from "../lib/probes/is-shown";

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("isShown (3.4.2)", () => {
  test("should read a dialog by its open state and another element by its boxes", () => {
    expect(isShown("#none")).toBe(false);
    document.body.innerHTML = '<dialog id="ask"></dialog><p id="line">a</p>';
    expect(isShown("#ask")).toBe(false);
    (document.getElementById("ask") as HTMLDialogElement).setAttribute(
      "open",
      ""
    );
    expect(isShown("#ask")).toBe(true);
    expect(isShown("#line")).toBe(false);
    vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
      {},
    ] as unknown as DOMRectList);
    expect(isShown("#line")).toBe(true);
  });
});
