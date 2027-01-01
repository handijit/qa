import { describe, expect, test } from "vitest";

import DEFAULT_FORMATS from "../lib/modules/default-formats";
import scanText from "../lib/modules/scan-text";

const scan = (text: string, options?: Parameters<typeof scanText>[1]) =>
  scanText([{ text, where: "p" }], options).map(
    ({ rule, message }) => `${rule}: ${message}`
  );

describe("scanText: forbidden terms", () => {
  test("should catch the TASARIM words with their Turkish endings", () => {
    expect(scan("Hesaplar")).toEqual([
      'text.forbidden: Yasak terim "Hesaplar"; yerine: Müşteri (tedarikçiyse Tedarikçi)',
    ]);
    expect(scan("Kaynağı seçin")[0]).toContain('"Kaynağı"');
    expect(scan("Cari listesi")[0]).toContain('"Cari"');
    expect(scan("Servis nesnesi")[0]).toContain('"nesnesi"');
    expect(scan("Kartsız parça")[0]).toContain('"Kartsız"');
    expect(scan("Kip")[0]).toContain('"Kip"');
    expect(scan("Mod")[0]).toContain('"Mod"');
    expect(scan("Lokasyonlar")[0]).toContain('"Lokasyon');
    expect(scan("Modüller")[0]).toContain('"Modüller"');
    expect(scan("Kayıt türü")[0]).toContain('"Kayıt türü"');
    expect(scan("Dashboard")[0]).toContain("Bugün");
    expect(scan("Workflow")[0]).toContain("İş akışı");
    expect(scan("Status")[0]).toContain("Durum");
    expect(scan("Senkronize et")[0]).toContain("Eşitle");
    expect(scan("Validasyon")[0]).toContain("Kontrol");
    expect(scan("Parametreler")[0]).toContain("Ayar");
  });

  test("should leave words that only start like a forbidden one", () => {
    expect(scan("Model, Hesapla, Hesaplama, Kartal, Modern")).toEqual([]);
  });

  test("should not report an allowed phrase", () => {
    expect(scan("Kredi kartıyla ödeyin")).toEqual([]);
    expect(scan("Kartlar")).toHaveLength(1);
    expect(scan("Müşteri kartı")).toHaveLength(1);
    expect(scan("Özel Kart", { allow: [/özel kart/iu] })).toEqual([]);
  });

  // The customer account rule (program-docs UX.md item 8): the account and the way to pay, not the customer.
  test("should free a customer's account (Hesap) and a way to pay (Kart), and nothing more", () => {
    for (const text of [
      "Hesap",
      "Hesap dökümü",
      "Hesap dökümünü yazdır",
      "Hesabı kapalı",
      "Kart",
    ])
      expect(scan(text), text).toEqual([]);
    expect(scan("Hesaplar")).toHaveLength(1);
    expect(scan("Hesap seçin")).toHaveLength(1);
    expect(scan("Cari hesap")).toHaveLength(2);
  });

  test("should match a string term as whole words, ignoring case", () => {
    const terms = [
      { pattern: "İş kartı", instead: "İş emri" },
      { pattern: "" },
      { pattern: "Fiş" },
    ];
    expect(scan("iş kartı açıldı", { terms })).toEqual([
      'text.forbidden: Yasak terim "iş kartı"; yerine: İş emri',
    ]);
    expect(scan("Fişler", { terms })).toEqual([]);
    expect(scan("Fiş", { terms })).toEqual([
      'text.forbidden: Yasak terim "Fiş"',
    ]);
  });

  test("should report one issue per distinct message", () => {
    expect(
      scanText([
        { text: "Hesaplar, Hesaplar", where: "a" },
        { text: "Hesaplar", where: "b" },
      ])
    ).toHaveLength(1);
  });
});

describe("scanText: technical traces", () => {
  test.each([
    ["workOrder.title", "text.raw-key"],
    ["Hata: errors.network_down", "text.raw-key"],
    ["Kalan: undefined", "text.raw-value"],
    ["NaN TL", "text.raw-value"],
    ["[object Object]", "text.raw-value"],
    ["{{ name }}", "text.raw-value"],
    ["Invalid Date", "text.raw-value"],
    ["123e4567-e89b-12d3-a456-426614174000", "text.id-code"],
    ["0f3a9c2b7d1e4f60a", "text.id-code"],
    ["WORK_ORDER_OPEN", "text.id-code"],
    ["work_order", "text.id-code"],
    ["workOrder", "text.id-code"],
    ["ID 42", "text.id-code"],
    ["R10 · Yaklaşan periyodik işler", "text.report-code"],
    ["Failed to fetch", "text.english"],
    ["TypeError: Cannot read properties of null", "text.english"],
    ["Request failed with status code 500", "text.english"],
    ["HTTP 404", "text.english"],
    ["at render (app.js:10:5)", "text.english"],
    ["Save", "text.english"],
  ])("should catch %j as %s", (text, rule) => {
    expect(
      scanText([{ text, where: "p" }]).map((issue) => issue.rule)
    ).toContain(rule);
  });

  // The ETTN of an e-document: a random number whose parts may look like a report's code.
  test("should read a UUID in capitals as the document number it is", () => {
    expect(scan("ETTN 7C1D4E2A-AE98-AB12-B7C1-F3A09D5E6B21")).toEqual([]);
    expect(scan("R10 - Yaklaşan işler")).toHaveLength(1);
  });

  test("should report a trace once, by the first rule that reads it", () => {
    expect(scan("workOrder.title")).toEqual([
      'text.raw-key: Çevrilmemiş metin anahtarı "workOrder.title"',
    ]);
  });

  test("should leave a unit of measure with a lower-case prefix: kW, kWh, mA, kPa", () => {
    expect(
      scan(
        "Kapasite (kW): 24 kW, 3.600 kWh, 2.000 mAh, 1,2 kPa, 50 kHz, 35 dB, 230 kV, 10 mA"
      )
    ).toEqual([]);
    // A code that only looks like a unit is still one.
    expect(scan("kWatt")).toEqual(['text.id-code: Teknik kod "kWatt"']);
  });

  test("should leave domains, file names, numbers and plain Turkish", () => {
    expect(
      scan(
        "www.handijit.com, rapor.pdf, sürüm 1.2.0, 34 ABC 123, Fatura no 2026000123, Kaydet, Ara"
      )
    ).toEqual([]);
  });

  test("should skip the traces when asked", () => {
    expect(scan("undefined", { technical: false })).toEqual([]);
  });
});

describe("scanText: formats", () => {
  test.each([
    ["1.234,56 TL", []],
    ["-12,00 TL", []],
    ["1234,5 TL", ["format.money"]],
    ["₺1.234,56", ["format.money"]],
    ["15.12.2026", []],
    ["2026-12-15", ["format.date"]],
    ["5/1/2026", ["format.date"]],
    ["0532 900 00 00", []],
    ["05329000000", ["format.phone"]],
    ["+90 532 900 00 00", ["format.phone"]],
    ["34 ABC 123", []],
    ["34ABC123", ["format.plate"]],
    // A tyre size is no plate (3.3.1).
    ["205/55 R16", []],
    ["Ebat 195/65R15, plaka 34ABC123", ["format.plate"]],
    ["%18", []],
    ["18 %", ["format.percent"]],
  ])("%j", (text, rules) => {
    expect(scanText([{ text, where: "p" }]).map((issue) => issue.rule)).toEqual(
      rules
    );
  });

  test("should say what is wrong and the right form", () => {
    expect(scan("1234 TL")).toEqual([
      'format.money: Para biçimi "1234 TL"; doğrusu: 1.234,56 TL',
    ]);
  });

  test("should read a consumer's global or sticky pattern statelessly", () => {
    const rule = {
      id: "code",
      label: "Kod",
      find: /K-\d+/,
      valid: /^K-\d{3}$/gy,
      example: "K-123",
    };
    const issues = scanText(
      [
        { text: "K-123 K-123", where: "p" },
        { text: "K-12", where: "p" },
      ],
      { formats: [rule] }
    );
    expect(issues.map((issue) => issue.message)).toEqual([
      'Kod biçimi "K-12"; doğrusu: K-123',
    ]);
  });

  test("should run the defaults when no formats are given", () => {
    expect(DEFAULT_FORMATS.map(({ id }) => id)).toEqual([
      "money",
      "date",
      "phone",
      "plate",
      "percent",
    ]);
  });
});

describe("scanText: money marked by ui", () => {
  test("should flag a marked amount without a trailing TL, and leave a whole one to the format rule", () => {
    const issues = scanText([
      { text: "1.068,00", where: "td", kind: "money" },
      { text: "1.068,00 TL", where: "td", kind: "money" },
      { text: "–", where: "td", kind: "money" },
      { text: "₺5,00", where: "span", kind: "money" },
    ]);
    expect(issues.map(({ rule, message }) => `${rule}: ${message}`)).toEqual([
      'format.money: Para biçimi "1.068,00"; tutar birimiyle biter: 1.234,56 TL, 1.234,56 USD',
      'format.money: Para biçimi "₺5,00"; tutar birimiyle biter: 1.234,56 TL, 1.234,56 USD',
    ]);
  });

  test("should take an amount in another currency written whole, and still find one that is not", () => {
    const found = (texts: string[]) =>
      scanText(
        texts.map((text) => ({ text, where: "td", kind: "money" as const }))
      ).map(({ message }) => message.slice(12).split(";")[0]);
    expect(
      found(["1.250,00 USD", "-1.250,00 EUR", "−5,00 GBP", "0,50 USD", "–"])
    ).toEqual([]);
    // Ungrouped, one decimal, English separators, no space, a sign, the lira's code, no amount.
    const wrong = [
      "1250,00 USD",
      "1.250,0 USD",
      "1,250.00 USD",
      "1.250,00USD",
      "$1.250,00",
      "1.250,00 TRY",
      "1.250,00 usd",
      "USD",
      "0",
      "-",
    ];
    expect(found(wrong)).toEqual(wrong.map((text) => `"${text}"`));
  });

  test("should skip the marked amounts when no formats are checked", () => {
    expect(
      scanText([{ text: "1.068,00", where: "td", kind: "money" }], {
        formats: [],
      })
    ).toEqual([]);
  });

  test("should take a note's name on a field's label, and only there", () => {
    const found = (text: string, kind?: "label") =>
      scanText([
        { text, where: "x", ...(kind === undefined ? {} : { kind }) },
      ]).map(({ rule }) => rule);
    for (const note of ["200 TL", "50 TL", "1 TL"]) {
      expect(found(note, "label")).toEqual([]);
      expect(found(note)).toEqual(["format.money"]);
    }
    expect(found("300 TL", "label")).toEqual(["format.money"]);
    expect(found("200 TL borç", "label")).toEqual(["format.money"]);
  });
});
