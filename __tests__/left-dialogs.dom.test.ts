import { afterEach, beforeEach, expect, test, vi } from "vitest";

import leftDialogs from "../lib/probes/left-dialogs";

/** A shell of open tabs; `open`: the tab whose dialog is drawn again when it is shown. */
const shell = (tabs: string[], shown: number, open: Record<string, string>) => {
  document.body.innerHTML = `<nav class="hd-tab-strip"><ul>${tabs
    .map(
      (tab, index) =>
        `<li><button class="hd-tab-strip__name"${index === shown ? ' aria-current="page"' : ""}>${tab}</button></li>`
    )
    .join("")}</ul></nav><main></main>`;
  const main = document.querySelector("main") as HTMLElement;
  const names = Array.from(
    document.querySelectorAll<HTMLElement>(".hd-tab-strip__name")
  );
  for (const name of names)
    name.addEventListener("click", () => {
      for (const each of names) each.removeAttribute("aria-current");
      name.setAttribute("aria-current", "page");
      main.innerHTML = "";
      setTimeout(() => {
        main.innerHTML = open[String(name.textContent)] ?? "";
      }, 60);
    });
  return {
    main,
    current: () =>
      document.querySelector(".hd-tab-strip__name[aria-current]")?.textContent,
  };
};

beforeEach(() => {
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    {},
  ] as unknown as DOMRectList);
});
afterEach(() => {
  vi.restoreAllMocks();
});

test("a dialog left open in a tab behind is named with its tab, and the shown tab stays", async () => {
  const { current } = shell(["Müşteriler", "Kasa", "Stok", "Ayşe"], 3, {
    Müşteriler: `<dialog open aria-labelledby="t"><h2 id="t">Yeni müşteri</h2></dialog>`,
    Kasa: `<div role="dialog" aria-modal="true" aria-label="Tahsilat"></div>`,
    Stok: `<dialog open><h2>Yeni malzeme</h2></dialog>`,
  });
  expect(await leftDialogs({ waitMs: 200 })).toEqual([
    { tab: "Müşteriler", title: "Yeni müşteri" },
    { tab: "Kasa", title: "Tahsilat" },
    { tab: "Stok", title: "Yeni malzeme" },
  ]);
  expect(current()).toBe("Ayşe");
});

test("closed dialogs, a program without tabs and one still at work are nothing", async () => {
  shell(["Müşteriler", "Ayşe"], 1, { Müşteriler: "<dialog></dialog>" });
  expect(await leftDialogs({ waitMs: 80 })).toEqual([]);
  document.body.innerHTML = "";
  expect(await leftDialogs({ waitMs: 80 })).toEqual([]);
  const { current, main } = shell(["Müşteriler", "Ayşe"], 1, {
    Müşteriler: "<dialog open></dialog>",
  });
  main.innerHTML = "<dialog open></dialog>";
  expect(await leftDialogs({ waitMs: 80 })).toEqual([]);
  expect(current()).toBe("Ayşe");
});

test("one without a name is still found", async () => {
  shell(["Müşteriler", "Ayşe"], 1, {
    Müşteriler: "<dialog open>Kaydet</dialog>",
  });
  expect(await leftDialogs({ waitMs: 200 })).toEqual([
    { tab: "Müşteriler", title: "" },
  ]);
});
