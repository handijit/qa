// The strip of tabs, drawn in jsdom with the places a browser would give it.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import watchTabs from "../lib/probes/watch-tabs";
import type { TabsIssue, TabsWatch } from "../lib/probes/watch-tabs";

type Place = {
  x?: number;
  y?: number;
  w?: number;
  top?: number;
  bottom?: number;
};
/** Where each tab stands, by its label without the count. */
let places: Record<string, Place>;

beforeEach(() => {
  places = {};
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (
    this: Element
  ) {
    return (this.closest("[hidden]") === null
      ? [{}]
      : []) as unknown as DOMRectList;
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const { x = 0, y = 0, w = 80, ...edges } = places[this.id] ?? {};
      return { x, y, width: w, top: 0, bottom: 0, ...edges } as DOMRect;
    }
  );
});
afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const strip = (...tabs: string[]): string =>
  `<div role="tablist">${tabs.join("")}</div>`;
const tab = (id: string, count = "", more = ""): string =>
  `<button role="tab" id="${id}" ${more}>${id}<span>${count}</span></button>`;
const watchAll = (from = 0): Promise<TabsWatch> =>
  watchTabs({ watchMs: 0, frames: 6, calmMs: 1, from });
const watch = async (from = 0): Promise<TabsIssue[]> =>
  (await watchAll(from)).issues;
/** Counted in frames, as the probe counts them: a slow machine changes nothing. */
const afterFrames = (frames: number, act: () => void): void => {
  if (frames === 0) act();
  else requestAnimationFrame(() => afterFrames(frames - 1, act));
};
const press = (id: string, act: () => void): void =>
  document.getElementById(id)?.addEventListener("click", act);
const count = (id: string): Element =>
  document.querySelector(`#${id} span`) as Element;

describe("watchTabs", () => {
  test("should say nothing of a strip that stands still, and leave the page as it was", async () => {
    document.body.innerHTML =
      strip(tab("Açık", "3"), tab("Biten", "1.204")) +
      `<dialog>${strip(tab("a"), tab("b"))}</dialog>` +
      `<div hidden>${strip(tab("c"), tab("d"))}</div>` +
      strip(tab("Tek"));
    press("Biten", () => {
      // Another count and half a pixel are no move.
      count("Açık").textContent = "4";
      places = { Açık: { x: 0.5 } };
    });
    expect(await watch()).toEqual([]);
  });

  // Guard: a program's policy (style-src 'self') refused the `<style>` of 3.27.0, which was read as a
  // console error of the program, and the wide bar was never there. A real browser: `npm run fixture`.
  test("should widen the scroll bars with a sheet the page's policy allows, and take only that one back", async () => {
    const own = new CSSStyleSheet();
    document.adoptedStyleSheets = [own];
    document.body.innerHTML = strip(tab("Açık"), tab("Biten"));
    let during: string[] = [];
    press("Biten", () => {
      during = document.adoptedStyleSheets.map((sheet) =>
        Array.from(sheet.cssRules, ({ cssText }) => cssText).join(" ")
      );
      expect(document.querySelector("style")).toBeNull();
    });
    await watch();
    expect(during).toHaveLength(2);
    expect(during[1]).toContain("15px");
    expect(document.adoptedStyleSheets).toEqual([own]);
    document.adoptedStyleSheets = [];
  });

  test("should not take the strip's own scrolling for a move", async () => {
    document.body.innerHTML = strip(tab("Açık"), tab("Biten"));
    press("Biten", () => {
      (document.querySelector("[role=tablist]") as Element).scrollLeft = 30;
      places = { Açık: { x: -30 }, Biten: { x: -30 } };
    });
    expect(await watch()).toEqual([]);
  });

  test("should watch the strip from the top of the page, where a shorter page leaves it", async () => {
    document.body.innerHTML = `<div class="hd-app-shell__content">${strip(tab("Açık"), tab("Biten"))}</div>`;
    const pane = document.querySelector(
      ".hd-app-shell__content"
    ) as HTMLElement;
    let top = 160;
    Object.defineProperty(pane, "scrollTop", {
      get: () => top,
      set: (to: number) => {
        top = to;
        places = {
          ...places,
          Açık: { y: 100 - to },
          Biten: { y: 100 - to },
        };
      },
    });
    places = { Açık: { y: -60 }, Biten: { y: -60 } };
    // The page of "Biten" is short: the browser takes it to its top.
    press("Biten", () => {
      pane.scrollTop = 0;
    });
    expect(await watch()).toEqual([]);
    // From the top a strip that moves is said as before.
    press("Biten", () => {
      places = { Açık: { y: 120 }, Biten: { y: 120 } };
    });
    expect((await watch()).map(({ rule }) => rule)).toContain(
      "layout.tabs-move"
    );
  });

  test("should say the greatest move, and the count that was gone for a blink", async () => {
    document.body.innerHTML = strip(
      tab("Açık", "3"),
      tab("Biten", "12", 'aria-selected="true"'),
      tab("Kapalı", "", "disabled")
    );
    const back = vi.fn();
    press("Biten", back);
    press("Açık", () => {
      count("Biten").textContent = "";
      places = { Açık: { y: 2 }, Biten: { x: 16.5, w: 60 } };
      afterFrames(3, () => {
        count("Biten").textContent = "12";
        places = {};
      });
    });
    expect(await watch()).toEqual([
      {
        rule: "layout.tabs-move",
        target: "Açık",
        detail: '"Biten" genişlik 80 → 60 px',
      },
      { rule: "layout.tab-count", target: "Açık", detail: "Biten" },
    ]);
    // Pressed in its turn, and once more to leave the page on the tab it was on.
    expect(back).toHaveBeenCalledTimes(2);
  });

  test("should say a strip that goes away or changes its tabs", async () => {
    document.body.innerHTML = strip(tab("Açık"), tab("Biten"), tab("İptal"));
    press("Açık", () => document.getElementById("İptal")?.remove());
    press("Biten", () => {
      document.body.innerHTML = "";
    });
    expect(await watch()).toEqual([
      {
        rule: "layout.tabs-move",
        target: "Açık",
        detail: "şeritteki sekmeler değişti: Açık, Biten",
      },
      {
        rule: "layout.tabs-move",
        target: "Biten",
        detail: "şerit ekrandan gitti",
      },
    ]);
  });

  test("should watch the strip inside a tab after the page's own, or it alone", async () => {
    document.body.innerHTML =
      strip(tab("Açık"), tab("Biten")) + strip(tab("Gün"), tab("Hafta"));
    press("Biten", () => {
      places = { Açık: { y: 9 } };
      afterFrames(3, () => (places = {}));
    });
    press("Hafta", () => {
      places = { Gün: { x: 55 } };
    });
    expect((await watch()).map(({ target }) => target)).toEqual([
      "Biten",
      "Hafta",
    ]);
    places = {};
    expect((await watch(1)).map(({ target }) => target)).toEqual(["Hafta"]);
  });

  describe("the frame around the page", () => {
    const frame = (more = ""): string =>
      `<div class="hd-shell-bar__search" id="search"></div>
       <main><div class="hd-app-shell__content" id="pane">${strip(tab("Açık"), tab("Biten"))}</div></main>${more}`;
    const foot = '<footer class="hd-status-bar" id="foot"></footer>';
    const stand = (): Record<string, Place> => ({
      search: { x: 330, w: 320 },
      pane: { bottom: 668 },
      foot: { top: 668 },
    });
    const heights = (main: number, inside: number): void => {
      const element = document.querySelector("main") as Element;
      Object.defineProperty(element, "clientHeight", {
        configurable: true,
        value: main,
      });
      Object.defineProperty(element, "scrollHeight", {
        configurable: true,
        value: inside,
      });
    };

    test("should say nothing where it stands, and give the search's place", async () => {
      document.body.innerHTML = frame(foot);
      places = stand();
      expect(await watchAll()).toEqual({
        issues: [],
        search: { x: 330, w: 320 },
      });
      document.body.innerHTML = frame();
      expect(await watch()).toEqual([]);
    });

    test("should read the pane that is drawn, not the one of a tab behind it", async () => {
      document.body.innerHTML = `<div hidden><div class="hd-app-shell__content" id="behind"></div></div>${frame(foot)}`;
      places = { ...stand(), behind: { bottom: 0 } };
      expect(await watch()).toEqual([]);
    });

    test("should say a second scrollbar and a band over the figures, once", async () => {
      document.body.innerHTML = frame(foot);
      places = { ...stand(), pane: { bottom: 646 } };
      heights(648, 1128);
      expect(await watch()).toEqual([
        {
          rule: "layout.second-scroll",
          target: "",
          detail: "1128 > 648 px",
        },
        { rule: "layout.pane-gap", target: "", detail: "22 px" },
      ]);
    });

    test("should say it of the tab that brings it, and a search that moves or goes", async () => {
      document.body.innerHTML = frame(foot);
      places = stand();
      press("Açık", () => {
        places = { ...stand(), search: { x: 412.5, w: 320 } };
      });
      press("Biten", () => {
        document.getElementById("search")?.setAttribute("hidden", "");
        heights(648, 700);
      });
      expect(await watch()).toEqual([
        {
          rule: "layout.search-moves",
          target: "Açık",
          detail: "330/320 → 412,5/320 px",
        },
        {
          rule: "layout.search-moves",
          target: "Biten",
          detail: "arama kutusu gitti",
        },
        {
          rule: "layout.second-scroll",
          target: "Biten",
          detail: "700 > 648 px",
        },
      ]);
    });
  });
});
