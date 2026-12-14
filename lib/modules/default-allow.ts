/**
 * Phrases that contain a forbidden word but mean something else: a payment card is a "kart".
 * A product's own exceptions are added by spreading this list.
 */
const DEFAULT_ALLOW: readonly (string | RegExp)[] = [
  "Kredi kartı",
  "Kredi kartıyla",
  "Banka kartı",
  "Banka kartıyla",
];

export default DEFAULT_ALLOW;
