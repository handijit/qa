import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import inspectForm from "../lib/probes/inspect-form";
import inspectNav from "../lib/probes/inspect-nav";

const OPTIONS = {
  back: "[data-qa-back]",
  crumb: '.hd-shell-bar__crumb, [data-qa-crumb], nav[aria-label="Sayfa yolu"]',
  settings: ".hd-settings__nav",
  settingsNames: ["Firma", "Lisans"],
};

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
    width: 20,
    height: 20,
  } as DOMRect);
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    {},
  ] as unknown as DOMRectList);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("inspectNav (3.8, TASARIM §2)", () => {
  test("reads Back and whether it is disabled", () => {
    expect(inspectNav(OPTIONS).back).toBeNull();
    document.body.innerHTML =
      '<button data-qa-back="history" disabled aria-label="Geri"></button>';
    expect(inspectNav(OPTIONS).back).toEqual({ disabled: true });
    document.body.innerHTML =
      '<button data-qa-back="history" aria-label="Geri"></button>';
    expect(inspectNav(OPTIONS).back).toEqual({ disabled: false });
  });

  test("finds an arrow in the crumb, as an icon or a character", () => {
    document.body.innerHTML =
      '<nav class="hd-shell-bar__crumb"><button>İş emirleri</button> / IE-1</nav>';
    expect(inspectNav(OPTIONS).crumbArrow).toBeNull();
    document.body.innerHTML =
      '<nav class="hd-shell-bar__crumb"><button><svg></svg>İş emirleri</button></nav>';
    expect(inspectNav(OPTIONS).crumbArrow).toBe("İş emirleri");
    document.body.innerHTML =
      '<nav aria-label="Sayfa yolu"><a>← Müşteriler</a></nav>';
    expect(inspectNav(OPTIONS).crumbArrow).toBe("← Müşteriler");
  });

  test("names the sections of Ayarlar outside the closed list (3.11)", () => {
    expect(inspectNav(OPTIONS).unknownSections).toEqual([]);
    document.body.innerHTML = `<nav class="hd-settings__nav">
      <button data-section="company">Kurum bilgisi</button>
      <button data-section="staff">Personel</button>
      <button data-section="license"><span>Lisans</span></button></nav>`;
    expect(inspectNav(OPTIONS).unknownSections).toEqual(["Personel"]);
  });

  test("says when a dialog is open", () => {
    document.body.innerHTML = '<div role="dialog" aria-modal="true"></div>';
    expect(inspectNav(OPTIONS).hasDialog).toBe(true);
  });
});

describe("inspectForm (3.8, TASARIM §5)", () => {
  test("marks the dialog's first one-line field and reads the outcome", () => {
    expect(inspectForm({ action: "mark" }).field).toBeNull();
    document.body.innerHTML = `<dialog open>
      <input type="checkbox" />
      <label for="a">Ad</label><input id="a" />
      <input id="b" aria-invalid="true" />
    </dialog>`;
    expect(inspectForm({ action: "mark" }).field).toBe("Ad");
    expect(document.querySelector("[data-qa-enter]")?.id).toBe("a");
    (document.getElementById("b") as HTMLInputElement).focus();
    expect(inspectForm({ action: "read" })).toMatchObject({
      isOpen: true,
      hasInvalid: true,
      isFocusOnFirstInvalid: true,
    });
    expect(document.querySelector("[data-qa-enter]")).toBeNull();
  });

  test("a closed dialog is a saved form", () => {
    document.body.innerHTML = '<dialog open><input aria-label="Ad" /></dialog>';
    expect(inspectForm({ action: "mark" }).field).toBe("Ad");
    document.querySelector("dialog")?.removeAttribute("open");
    expect(inspectForm({ action: "read" }).isOpen).toBe(false);
  });

  test("the focus elsewhere than the first invalid field is read as such", () => {
    document.body.innerHTML =
      '<dialog open><input aria-label="Ad" /><input aria-label="Tel" aria-invalid="true" /></dialog>';
    inspectForm({ action: "mark" });
    expect(inspectForm({ action: "read" }).isFocusOnFirstInvalid).toBe(false);
  });

  test("skips fields that cannot take Enter and reads a role=dialog host", () => {
    document.body.innerHTML = `<div role="dialog" aria-modal="true">
      <input disabled aria-label="Kapalı" />
      <input readonly aria-label="Salt" />
      <input aria-expanded="true" aria-label="Açık" />
      <input name="kod" />
      <span aria-invalid="true"><input aria-label="İç" /></span>
    </div>`;
    expect(inspectForm({ action: "mark" }).field).toBe("kod");
    (document.querySelector('[aria-label="İç"]') as HTMLInputElement).focus();
    expect(inspectForm({ action: "read" })).toMatchObject({
      isOpen: true,
      isFocusOnFirstInvalid: true,
    });
    expect(inspectForm({ action: "read" }).isOpen).toBe(false);
  });

  test("a field with no name and no box is not marked", () => {
    document.body.innerHTML = "<dialog open><input /></dialog>";
    expect(inspectForm({ action: "mark" }).field).toBe("");
    vi.spyOn(Element.prototype, "getClientRects").mockReturnValue(
      [] as unknown as DOMRectList
    );
    document.body.innerHTML =
      '<dialog open><input aria-label="Gizli" /></dialog>';
    expect(inspectForm({ action: "mark" }).field).toBeNull();
  });
});

describe("inspectNav, what is not on screen (3.8)", () => {
  test("a hidden or boxless Back is no Back; aria-disabled and an image arrow are read", () => {
    document.body.innerHTML =
      '<div style="display:none"><button data-qa-back></button></div>';
    expect(inspectNav(OPTIONS).back).toBeNull();
    document.body.innerHTML =
      '<div style="visibility:hidden"><button data-qa-back></button></div>';
    expect(inspectNav(OPTIONS).back).toBeNull();
    document.body.innerHTML =
      '<a data-qa-back aria-disabled="true">Geri</a><nav data-qa-crumb><img alt="" />Liste</nav>';
    expect(inspectNav(OPTIONS)).toMatchObject({
      back: { disabled: true },
      crumbArrow: "Liste",
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      width: 0,
      height: 0,
    } as DOMRect);
    expect(inspectNav(OPTIONS)).toMatchObject({ back: null, crumbArrow: null });
  });
});
