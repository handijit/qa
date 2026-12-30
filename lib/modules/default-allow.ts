/**
 * Phrases that contain a forbidden word but mean something else: a payment card is a "kart".
 * A product's own exceptions are added by spreading this list.
 */
const DEFAULT_ALLOW: readonly (string | RegExp)[] = [
  "Kredi kartı",
  "Kredi kartıyla",
  "Banka kartı",
  "Banka kartıyla",
  // The customer account rule (program-docs UX.md item 8): a customer's account is "Hesap" (its
  // tab, its statement, its state) and a way to pay is "Kart"; neither names the customer or a
  // product. Only these exact uses are free.
  /Hesap dökümü(?:nü|nün)?/u,
  "Hesabı kapalı",
  /^Hesap$/u,
  /^Kart$/u,
  // The firm's own, at a bank (app-kit's "Firma" settings).
  /^Banka hesapları$/u,
  /^Banka hesabı ekle$/u,
  /^\d+\. banka hesabı$/u,
  /^Hesap sahibi$/u,
  // A column of what was paid by card, and a laboratory test.
  /^Kart \(TL\)$/u,
  "Vitamin B12",
];

export default DEFAULT_ALLOW;
