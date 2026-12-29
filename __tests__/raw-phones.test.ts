import { exportTables } from "@handijitcom/data/sheet";
import { describe, expect, test } from "vitest";

import rawPhones from "../lib/modules/raw-phones";
import scanText from "../lib/modules/scan-text";

const sheetOf = (phone: string, format: "csv" | "xlsx") =>
  exportTables(
    [
      {
        name: "Müşteriler",
        columns: [
          { header: "Ad", kind: "text" },
          { header: "Telefon", kind: "text" },
        ],
        rows: [["Ali Kaya", phone]],
      },
    ],
    format
  );

describe("rawPhones", () => {
  test("a Turkish number as it is stored, however it is spaced, each once", async () => {
    expect(
      await rawPhones(
        "<p>Tel: +905321112233</p><p>+90 (532) 111 22 33</p><td>+905321112233</td>"
      )
    ).toEqual(["+905321112233", "+90 (532) 111 22 33"]);
  });

  test("a number as it is read, another country's and a link's address are left", async () => {
    expect(
      await rawPhones(`<html><head><title>+905321112233</title></head>
        <style>a::after { content: "+905321112233" }</style>
        <p>0532 111 22 33 · +49 30 1234567 · +9053211122334455</p>
        <a href="https://wa.me/+905321112233">WhatsApp</a></html>`)
    ).toEqual([]);
  });

  test.each(["xlsx", "csv"] as const)(
    "the cells of a %s file",
    async (format) => {
      expect(await rawPhones(sheetOf("+905321112233", format))).toEqual([
        "+905321112233",
      ]);
      expect(await rawPhones(sheetOf("0532 111 22 33", format))).toEqual([]);
    }
  );

  test("bytes that are no spreadsheet are said, not passed", async () => {
    await expect(
      rawPhones(new TextEncoder().encode("PK\u0003\u0004 broken"))
    ).rejects.toThrow("no spreadsheet");
  });
});

test("a paper is read for raw numbers alone, whatever formats are asked for", () => {
  const paper = {
    text: "Hesaplar 1234 TL\n+905321112233\n0532 111 22 33",
    where: "iframe",
    kind: "paper" as const,
  };
  expect(scanText([paper], { formats: [] })).toEqual([
    {
      check: "format",
      rule: "format.raw-phone",
      message: 'Çıktıda ham telefon "+905321112233"; doğrusu: 0532 900 00 00',
      target: "iframe: +905321112233",
    },
  ]);
});
