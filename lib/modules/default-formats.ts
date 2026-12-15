import type { FormatRule } from "../types";

/**
 * The value formats of TASARIM.md section 9. `find` catches a value of the kind in any of its
 * usual spellings; `valid` is the one correct spelling of the whole value.
 */
const DEFAULT_FORMATS: readonly FormatRule[] = [
  {
    id: "money",
    label: "Para",
    find: /(?:₺|TRY)\s?\d[\d.,]*|\d[\d.,]*\s?(?:TL|₺|TRY)(?![\p{L}])/gu,
    valid: /^-?\d{1,3}(?:\.\d{3})*,\d{2} TL$/u,
    example: "1.234,56 TL",
  },
  {
    id: "date",
    label: "Tarih",
    find: /(?<![\d.])(?:\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}[./-]\d{1,2}[./-]\d{1,2})(?![\d.])/gu,
    valid: /^\d{2}\.\d{2}\.\d{4}$/u,
    example: "15.12.2026",
  },
  {
    id: "phone",
    label: "Telefon",
    find: /(?<![\d.,])(?:\+90[\s-]?|0)\(?[2-5]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}(?![\d.,])/gu,
    valid: /^0[2-5]\d{2} \d{3} \d{2} \d{2}$/u,
    example: "0532 900 00 00",
  },
  {
    id: "plate",
    label: "Plaka",
    // Not part of a larger number: a tyre size "205/55 R16" holds "55 R16" (3.3.1).
    find: /(?<![\p{L}\d/.,])(?:0[1-9]|[1-7]\d|8[01])[\s-]?[A-Z]{1,3}[\s-]?\d{2,4}(?![\p{L}\d/.,])/gu,
    valid: /^(?:0[1-9]|[1-7]\d|8[01]) [A-Z]{1,3} \d{2,4}$/u,
    example: "34 ABC 123",
  },
  {
    id: "percent",
    label: "Yüzde",
    find: /(?<![\d%])\d+(?:[.,]\d+)?\s?%/gu,
    valid: /^%\d+(?:,\d+)?$/u,
    example: "%18",
  },
];

export default DEFAULT_FORMATS;
