import { describe, expect, test, vi } from "vitest";

import countInput from "../lib/probes/count-input";

// A file of its own: the counter's listeners stay on the document for the file's life.
describe("countInput by default", () => {
  test("should ignore events the page's script makes, by default, and work without the binding", () => {
    const calls: string[] = [];
    vi.stubGlobal("__hdQaInput", (kind: string) => calls.push(kind));
    countInput();
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "a", bubbles: true })
    );
    expect(calls).toEqual([]);
    vi.stubGlobal("__hdQaInput", undefined);
    Reflect.deleteProperty(window, "__hdQaCounting");
    countInput(() => true);
    expect(() =>
      document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    ).not.toThrow();
  });
});
