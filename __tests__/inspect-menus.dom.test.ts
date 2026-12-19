import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectMenus from "../lib/probes/inspect-menus";

// jsdom has no layout: every element is a 100 × 20 box unless it says `data-box="0 0 0 0"`.
beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const empty = this.getAttribute("data-box") === "0 0 0 0";
      return { width: empty ? 0 : 100, height: empty ? 0 : 20 } as DOMRect;
    }
  );
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("inspectMenus (visible Yazdır)", () => {
  test("should tag the view's menu buttons and see no print button among the visible ones", () => {
    document.body.innerHTML = `
      <span data-qa-more="9">eski</span>
      <button type="button" aria-haspopup="menu">Diğer işlemler</button>
      <button type="button" aria-haspopup="true" aria-label="Satır işlemleri"></button>
      <button type="button" aria-haspopup="menu" hidden>Gizli</button>
      <nav><button type="button" aria-haspopup="menu">Kullanıcı</button></nav>
      <button type="button" style="display: none">Yazdır</button>
      <button type="button" data-box="0 0 0 0">Yazdır</button>
      <div style="visibility: hidden"><button type="button">Yazdır</button></div>
    `;
    expect(inspectMenus("triggers")).toEqual({
      count: 2,
      hasVisiblePrint: false,
    });
    expect(
      [...document.querySelectorAll("[data-qa-more]")].map((element) =>
        element.getAttribute("data-qa-more")
      )
    ).toEqual(["0", "1"]);
  });

  test("should see a visible print button, a link too, but not a menu's trigger named so", () => {
    document.body.innerHTML = `<button type="button" aria-haspopup="menu">Yazdır seçenekleri</button><a href="#">Fişi yazdır</a>`;
    expect(inspectMenus("triggers")).toEqual({
      count: 1,
      hasVisiblePrint: true,
    });
  });

  test("should read the open dialog's buttons alone while one is open", () => {
    document.body.innerHTML = `
      <button type="button">Yazdır</button>
      <div role="dialog"><button type="button" aria-haspopup="menu">Diğer</button></div>
    `;
    expect(inspectMenus("triggers")).toEqual({
      count: 1,
      hasVisiblePrint: false,
    });
  });

  test("should read the open menu's visible items", () => {
    document.body.innerHTML = `
      <div role="menu">
        <button role="menuitem" type="button">İş emri yazdır</button>
        <button role="menuitem" type="button" hidden>Sil</button>
        <button role="menuitem" type="button" aria-label="PDF kaydet"></button>
        <button role="menuitem" type="button"></button>
      </div>
      <button role="menuitem" type="button">Menü dışı</button>
    `;
    expect(inspectMenus("items")).toEqual(["İş emri yazdır", "PDF kaydet", ""]);
  });
});
