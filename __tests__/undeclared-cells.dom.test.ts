import { afterEach, describe, expect, test } from "vitest";

import { undeclaredCells } from "../lib";

const table = (
  headings: string,
  cells: readonly string[][],
  label = ' aria-label="Müşteriler"'
): void => {
  document.body.innerHTML += `<table${label}><thead><tr>${headings}</tr></thead><tbody>${cells
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("undeclaredCells", () => {
  test("should name the number and phone columns that say nothing", () => {
    table(
      '<th data-ui-edit="page">Ad</th><th>Telefon</th><th data-ui-edit="missing">Fiyat</th><th data-ui-edit="computed">Tutar</th><th>Not</th>',
      [
        ["Ayşe", "", "1", "2", "2026 000 12"],
        ["Can", "<button>0532 123 45 67</button>", "1", "2", ""],
      ]
    );
    expect(undeclaredCells()).toEqual([
      "Müşteriler › Telefon",
      "Müşteriler › Fiyat",
    ]);
  });

  test.each(["+905321234567", "0 (532) 123 45 67", "0212 555 10 20"])(
    "should know %s as a phone number",
    (phone) => {
      table('<th data-ui-edit="page">Ad</th><th>Tel</th>', [["Ayşe", phone]]);
      expect(undeclaredCells()).toEqual(["Müşteriler › Tel"]);
    }
  );

  test("should pass a phone column that is edited or says why not", () => {
    table(
      '<th data-ui-edit="yes">Telefon</th><th data-ui-edit="log">Aranan</th>',
      [["0532 123 45 67", "0532 123 45 67"]]
    );
    expect(undeclaredCells()).toEqual([]);
  });

  test("should leave a table without ui's marks, and an empty message's row", () => {
    table("<th>Telefon</th>", [["0532 123 45 67"]]);
    table('<th data-ui-edit="page">Ad</th><th>Telefon</th>', [["Kayıt yok."]]);
    expect(undeclaredCells()).toEqual([]);
  });

  test("should name what has no name, once, and read only what it is given", () => {
    const heading =
      '<th aria-label="Alış fiyatı" data-ui-edit="missing">₺</th><th data-ui-edit="missing"></th>';
    table(heading, [], "");
    table(heading, [], "");
    expect(undeclaredCells()).toEqual(["Tablo › Alış fiyatı", "Tablo › 2"]);
    expect(undeclaredCells(document.createElement("div"))).toEqual([]);
  });
});
