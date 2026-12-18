// Runs inside the page under test; self-contained (see inspect-page.ts): every name it uses is
// declared in its body.
//
// TASARIM §9 (owner, 18 Dec 2026): a date field is Turkish ("gg.aa.yyyy"), and a quantity of four
// digits or more is grouped ("48.250", as "84.250 km" elsewhere); a code is written as it is.

type UngroupedField = { label: string; text: string };

type FieldsInspection = {
  /** The page's language (`navigator.language`): a date field's format follows it. */
  language: string;
  /** Date and time fields on screen. */
  dateFields: number;
  /** One-line fields whose value or placeholder is a bare number of four digits or more. */
  ungrouped: UngroupedField[];
};

const inspectFields = (): FieldsInspection => {
  // A code, a year, a number written as it is: never grouped.
  const CODE =
    /kod|\bno\b|numara|telefon|yıl|plaka|iban|vkn|tckn|posta|şifre|parola|pin|seri|şasi|vin/iu;
  // A leading zero is no quantity (a phone, a code).
  const BARE = /^[1-9]\d{3,}$/u;
  const DATE_TYPES = ["date", "datetime-local", "month", "week", "time"];
  const TEXT_TYPES = ["", "text", "number", "search", "tel"];
  const shown = (element: Element): boolean => {
    if (element.getClientRects().length === 0) return false;
    const style = getComputedStyle(element);
    return style.visibility !== "hidden" && style.display !== "none";
  };
  const labelOf = (input: HTMLInputElement): string => {
    const labelled = input.getAttribute("aria-labelledby");
    const byId =
      labelled === null
        ? ""
        : labelled
            .split(/\s+/u)
            .map((id) => document.getElementById(id)?.textContent ?? "")
            .join(" ");
    return (
      input.labels?.[0]?.textContent ??
      input.getAttribute("aria-label") ??
      byId
    )
      .replace(/\s+/gu, " ")
      .trim();
  };
  const inputs = Array.from(document.querySelectorAll("input")).filter(shown);
  const ungrouped: UngroupedField[] = [];
  for (const input of inputs) {
    if (!TEXT_TYPES.includes(input.getAttribute("type") ?? "")) continue;
    if (input.hasAttribute("data-qa-code")) continue;
    const label = labelOf(input);
    if (CODE.test(label) || CODE.test(input.name.replace(/[_-]/gu, " ")))
      continue;
    const text = BARE.test(input.value.trim())
      ? input.value.trim()
      : BARE.test(input.placeholder.trim())
        ? input.placeholder.trim()
        : null;
    if (text !== null) ungrouped.push({ label, text });
  }
  return {
    language: navigator.language,
    dateFields: inputs.filter((input) => DATE_TYPES.includes(input.type))
      .length,
    ungrouped,
  };
};

export type { FieldsInspection, UngroupedField };
export default inspectFields;
