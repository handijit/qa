import { afterEach, describe, expect, test, vi } from "vitest";

import countInput from "../lib/probes/count-input";
import inspectForm from "../lib/probes/inspect-form";
import inspectNav from "../lib/probes/inspect-nav";
import settlePage from "../lib/probes/settle-page";
import watchMutations from "../lib/probes/watch-mutations";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("settlePage", () => {
  const stubFrames = () => {
    vi.stubGlobal("requestAnimationFrame", (done: () => void) =>
      setTimeout(done, 1)
    );
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.resolve() },
    });
  };

  test("should resolve true once the page has been still for the quiet time", async () => {
    stubFrames();
    const started = Date.now();
    const timer = setInterval(() => document.body.append("x"), 10);
    setTimeout(() => clearInterval(timer), 60);
    await expect(settlePage({ quietMs: 40, maxMs: 2000 })).resolves.toBe(true);
    expect(Date.now() - started).toBeGreaterThanOrEqual(90);
  });

  test("should wait while a pane is still scrolling (2.6)", async () => {
    stubFrames();
    const started = Date.now();
    const timer = setInterval(
      () => document.body.dispatchEvent(new Event("scroll")),
      10
    );
    setTimeout(() => clearInterval(timer), 60);
    await expect(settlePage({ quietMs: 40, maxMs: 2000 })).resolves.toBe(true);
    expect(Date.now() - started).toBeGreaterThanOrEqual(90);
  });

  test("should wait while a drawn part of the page says it is loading (3.6)", async () => {
    stubFrames();
    const busy = document.createElement("div");
    busy.setAttribute("aria-busy", "true");
    document.body.append(busy);
    // jsdom draws nothing: the mark is drawn while it has a box.
    vi.spyOn(busy, "getClientRects").mockReturnValue([{}] as never);
    const started = Date.now();
    // The data arrives without a DOM change before it: only the busy mark tells.
    setTimeout(() => busy.setAttribute("aria-busy", "false"), 150);
    await expect(settlePage({ quietMs: 40, maxMs: 2000 })).resolves.toBe(true);
    expect(Date.now() - started).toBeGreaterThanOrEqual(150);
    // A busy mark that is not drawn (a hidden pane) does not hold the page.
    const hidden = document.createElement("div");
    hidden.setAttribute("aria-busy", "true");
    document.body.append(hidden);
    const quick = Date.now();
    await expect(settlePage({ quietMs: 40, maxMs: 2000 })).resolves.toBe(true);
    expect(Date.now() - quick).toBeLessThan(150);
  });

  test("should resolve false at the longest wait on a page that never stops", async () => {
    stubFrames();
    const timer = setInterval(() => document.body.append("x"), 5);
    await expect(settlePage({ quietMs: 40, maxMs: 120 })).resolves.toBe(false);
    clearInterval(timer);
  });
});

describe("watchMutations", () => {
  test("should count DOM changes between arm and read, not the gates' own marks", async () => {
    expect(watchMutations("read")).toBe(0);
    expect(watchMutations("arm")).toBe(0);
    document.body.setAttribute("data-qa-control", "1");
    await Promise.resolve();
    expect(watchMutations("read")).toBe(0);
    watchMutations("arm");
    watchMutations("arm");
    document.body.append(document.createElement("p"));
    await Promise.resolve();
    expect(watchMutations("read")).toBe(1);
    expect(watchMutations("read")).toBe(0);
  });
});

describe("countInput", () => {
  test("should report the user's clicks, key presses, typed text and select choices once installed", () => {
    const calls: [string, number][] = [];
    vi.stubGlobal("__hdQaInput", (kind: string, amount: number) =>
      calls.push([kind, amount])
    );
    countInput(() => true);
    countInput(() => true);
    document.body.innerHTML =
      '<input id="i" /><textarea id="t"></textarea><select id="s"><option>a</option><option>b</option></select><div id="d"></div>';
    const input = document.querySelector("#i") as HTMLInputElement;
    const select = document.querySelector("#s") as HTMLSelectElement;
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "a", bubbles: true })
    );
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Shift", bubbles: true })
    );
    input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    input.value = "ab";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 1000);
    input.value = "Mehmet";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.value = "Mehmet";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    const area = document.querySelector("#t") as HTMLTextAreaElement;
    area.value = "xy";
    area.dispatchEvent(new Event("input", { bubbles: true }));
    document
      .querySelector("#d")
      ?.dispatchEvent(new Event("input", { bubbles: true }));
    select.value = "b";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    document.dispatchEvent(new Event("input"));
    document.dispatchEvent(new FocusEvent("focusin"));
    expect(calls).toEqual([
      ["click", 1],
      ["key", 1],
      ["key", 4],
      ["key", 1],
      ["key", 2],
      ["key", 1],
      ["click", 1],
      ["key", 1],
    ]);
  });
});

describe("probes from their own source", () => {
  test("should compile and run without anything around them, as Playwright sends them", () => {
    for (const probe of [settlePage, watchMutations, countInput]) {
      expect(typeof new Function(`return (${probe.toString()})`)()).toBe(
        "function"
      );
    }

    const watch = new Function(
      `return (${watchMutations.toString()})`
    )() as typeof watchMutations;
    expect(watch("arm")).toBe(0);
    expect(watch("read")).toBe(0);
  });

  test("3.8.1: the nav and form probes run from their own source (3.8.0 read a constant outside)", () => {
    const nav = new Function(
      `return (${inspectNav.toString()})`
    )() as typeof inspectNav;
    document.body.innerHTML =
      '<nav data-qa-crumb><a>← Liste</a></nav><dialog open><input aria-label="Ad" /></dialog>';
    expect(() =>
      nav({
        back: "[data-qa-back]",
        crumb: "[data-qa-crumb]",
        settings: "[data-qa-settings]",
        settingsNames: ["Firma"],
      })
    ).not.toThrow();
    const form = new Function(
      `return (${inspectForm.toString()})`
    )() as typeof inspectForm;
    expect(() => form({ action: "mark" })).not.toThrow();
    expect(() => form({ action: "read" })).not.toThrow();
    document.body.innerHTML = "";
  });
});
