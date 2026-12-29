import { afterEach, describe, expect, test } from "vitest";

import inspectImport from "../lib/probes/inspect-import";

const WIZARD = `
<main>
  <div data-testid="record-import">
    <ol>
      <li class="hd-wizard__step" data-state="done">Dosya</li>
      <li class="hd-wizard__step" data-state="current">Sütunlar</li>
    </ol>
    <div class="hd-wizard__problem"><div role="alert">Sütun  seçin.</div></div>
    <div class="hd-record-import__errors"><ul><li>Satır 2: Boş</li></ul></div>
  </div>
</main>
<div role="status">Aktarıldı</div><div role="status"></div>`;

describe("inspectImport", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  test("should see a white page", () => {
    expect(inspectImport("")).toEqual({
      isBlank: true,
      step: -1,
      problems: [],
      isKnown: false,
      notices: [],
      hasRow: false,
      rows: [],
      amounts: [],
    });
  });

  test("should read the wizard's step, what it refuses and the notices", () => {
    document.body.innerHTML = WIZARD;
    expect(inspectImport("")).toEqual({
      isBlank: false,
      step: 1,
      problems: ["Sütun seçin.", "Satır 2: Boş"],
      isKnown: false,
      notices: ["Aktarıldı"],
      hasRow: false,
      rows: [],
      amounts: [],
    });
  });

  test("should read the tab on view, not the one kept behind it", () => {
    document.body.innerHTML = `<div id="behind">${WIZARD}</div><ul><li>QA csv 1</li></ul>`;
    const behind = document.querySelector("#behind");
    const shown = function (this: Element): boolean {
      return !(behind as Element).contains(this);
    };
    Object.defineProperty(Element.prototype, "checkVisibility", {
      value: shown,
      configurable: true,
    });
    expect(inspectImport("QA csv 1")).toMatchObject({
      step: -1,
      problems: [],
      notices: [],
      hasRow: true,
    });
    delete (Element.prototype as { checkVisibility?: unknown }).checkVisibility;
  });

  test("should see that the preview knows the file's rows", () => {
    document.body.innerHTML =
      '<div data-testid="record-import"><section class="hd-record-import__alike"></section></div>';
    expect(inspectImport("").isKnown).toBe(true);
  });

  test("should give what the record's rows say and the amounts around the list", () => {
    document.body.innerHTML =
      "<main><p>Toplam <b>1.250,50 TL</b></p><p>Bakiye: -5,00 TL</p><p>3,125 kg</p><ul><li>QA csv 1 Geri alındı 99,00 TL</li><li>Kira 10,00 TL</li></ul></main>";
    expect(inspectImport("QA csv 1")).toMatchObject({
      hasRow: true,
      rows: ["QA csv 1 Geri alındı 99,00 TL"],
      amounts: ["1.250,50", "-5,00"],
    });
  });

  test("should find a record in a row, not in the words around the list", () => {
    document.body.innerHTML =
      '<p>"QA csv 1" için sonuç yok</p><table><tbody><tr><td>Ayşe</td></tr></tbody></table>';
    expect(inspectImport("QA csv 1").hasRow).toBe(false);
    document.body.innerHTML =
      "<table><tbody><tr><td>QA csv 1</td></tr></tbody></table>";
    expect(inspectImport("QA csv 1").hasRow).toBe(true);
  });

  test("should read what is drawn where the browser says it", () => {
    document.body.innerHTML = "<p>gizli</p>";
    Object.defineProperty(document.body, "innerText", {
      value: "",
      configurable: true,
    });
    expect(inspectImport("").isBlank).toBe(true);
    delete (document.body as { innerText?: string }).innerText;
  });
});
