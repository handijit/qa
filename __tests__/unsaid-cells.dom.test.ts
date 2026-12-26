import { afterEach, describe, expect, test } from "vitest";

import { unsaidCells } from "../lib";

const MARKED = "<button data-ui-cell-unsaid=''>Seçin</button>";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("unsaidCells", () => {
  test("should name each column with a marked cell once", () => {
    document.body.innerHTML = `<table aria-label="Stok, Ürünler">
      <thead><tr><th>Ad</th><th>Tür</th><th aria-label="Alış fiyatı">₺</th></tr></thead>
      <tbody>
        <tr><td>Eldiven</td><td>${MARKED}</td><td>${MARKED}</td></tr>
        <tr><td>Maske</td><td>${MARKED}</td><td><button>Seçin</button></td></tr>
      </tbody></table>`;
    expect(unsaidCells()).toEqual([
      "Stok, Ürünler › Tür",
      "Stok, Ürünler › Alış fiyatı",
    ]);
    expect(unsaidCells(document.createElement("div"))).toEqual([]);
  });

  test("should say the place of a column and a table without a name", () => {
    document.body.innerHTML = `<table><tbody><tr><td>Ad</td><td>${MARKED}</td></tr></tbody></table>`;
    expect(unsaidCells()).toEqual(["Tablo › 2"]);
  });
});
