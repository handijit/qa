import { TECHNICAL_RULES } from "../helpers/technical.helper";
import type { FormatRule, TermRule } from "../types";
import DEFAULT_ALLOW from "./default-allow";
import DEFAULT_FORMATS from "./default-formats";
import DEFAULT_TERMS from "./default-terms";
import { rawPhonesOf } from "./raw-phones";

/** A visible text and where it is (an element description). */
type TextUnit = {
  text: string;
  where: string;
  /**
   * "money": the whole text of a money-marked element (`data-qa-kind="money"`); "label": a field's
   * own label; "paper": all a printed page's preview shows, read for numbers as they are stored.
   */
  kind?: "money" | "label" | "paper";
};

/** Options of `scanText`. */
type TextScanOptions = {
  /** Forbidden words. Default `DEFAULT_TERMS`. */
  terms?: readonly TermRule[];
  /** Phrases never reported as forbidden. Default `DEFAULT_ALLOW`. */
  allow?: readonly (string | RegExp)[];
  /** Value formats. Default `DEFAULT_FORMATS`. */
  formats?: readonly FormatRule[];
  /** Also look for technical traces (raw keys and values, codes, English messages). Default true. */
  technical?: boolean;
};

/** One text problem. */
type TextIssue = {
  /** "text" for words and traces, "format" for values. */
  check: "text" | "format";
  /** E.g. "text.forbidden", "text.raw-key", "format.money". */
  rule: string;
  /** What is wrong, in Turkish. */
  message: string;
  /** The offending text and where it is. */
  target: string;
};

const LOCALE = "tr-TR";
const MONEY_UNIT = / TL$/u;
/**
 * An amount in another currency as TASARIM §9 writes one, whole: grouped, two decimals, the code
 * after it ("1.250,00 USD"). The lira's own code is not one: it reads TL.
 */
const FOREIGN_MONEY = /^[-−]?\d{1,3}(?:\.\d{3})*,\d{2} (?!TRY$|TRL$)[A-Z]{3}$/u;
/** A till count's field, named as people name the note or the coin it counts: no amount (3.19.4). */
const NOTE = /^(?:200|100|50|20|10|5|1) TL$/u;
const isWordChar = (char: string | undefined): boolean =>
  char !== undefined && /[\p{L}\p{N}_]/u.test(char);

/** The spans of `text` where `phrase` occurs as whole words, ignoring case. */
const phraseSpans = (text: string, phrase: string): [number, number][] => {
  const haystack = text.toLocaleLowerCase(LOCALE);
  const needle = phrase.toLocaleLowerCase(LOCALE);
  const spans: [number, number][] = [];
  if (needle === "") return spans;
  for (
    let at = haystack.indexOf(needle);
    at !== -1;
    at = haystack.indexOf(needle, at + 1)
  ) {
    const end = at + needle.length;
    if (!isWordChar(haystack[at - 1]) && !isWordChar(haystack[end])) {
      spans.push([at, end]);
    }
  }
  return spans;
};

/** The spans of every match of `pattern` (a copy with the global flag). */
const regexSpans = (text: string, pattern: RegExp): [number, number][] => {
  const flags = pattern.flags.includes("g")
    ? pattern.flags
    : `${pattern.flags}g`;
  return Array.from(text.matchAll(new RegExp(pattern.source, flags)))
    .filter((match) => match[0] !== "")
    .map((match) => [match.index, match.index + match[0].length]);
};

/** A stateless copy: a consumer's global or sticky pattern would remember its last match. */
const whole = (pattern: RegExp): RegExp =>
  new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ""));

const spansOf = (text: string, pattern: string | RegExp): [number, number][] =>
  typeof pattern === "string"
    ? phraseSpans(text, pattern)
    : regexSpans(text, pattern);

/** `text` with the allowed phrases blanked out, so no rule matches inside them. */
const mask = (text: string, allow: readonly (string | RegExp)[]): string => {
  const chars = text.split("");
  for (const pattern of allow) {
    for (const [start, end] of spansOf(text, pattern)) {
      chars.fill(" ", start, end);
    }
  }
  return chars.join("");
};

/**
 * Scans visible texts for forbidden words, technical traces and wrongly written values
 * (TASARIM.md section 9). Each issue appears once per distinct text.
 */
const scanText = (
  units: readonly TextUnit[],
  {
    terms = DEFAULT_TERMS,
    allow = DEFAULT_ALLOW,
    formats = DEFAULT_FORMATS,
    technical = true,
  }: TextScanOptions = {}
): TextIssue[] => {
  const issues: TextIssue[] = [];
  const seen = new Set<string>();
  const push = (issue: TextIssue): void => {
    const key = `${issue.rule}\u0000${issue.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    issues.push(issue);
  };

  for (const { text, where, kind } of units) {
    if (kind === "paper") {
      for (const value of rawPhonesOf(text))
        push({
          check: "format",
          rule: "format.raw-phone",
          message: `Çıktıda ham telefon "${value}"; doğrusu: 0532 900 00 00`,
          target: `${where}: ${value}`,
        });
      continue;
    }
    if (kind === "money") {
      // A marked amount is judged whole: without its currency the format rule cannot see it. A cell
      // that holds no amount shows the empty mark.
      if (
        formats.length > 0 &&
        text !== "–" &&
        !MONEY_UNIT.test(text) &&
        !FOREIGN_MONEY.test(text)
      ) {
        push({
          check: "format",
          rule: "format.money",
          message: `Para biçimi "${text}"; tutar birimiyle biter: 1.234,56 TL, 1.234,56 USD`,
          target: `${where}: ${text}`,
        });
      }
      continue;
    }
    const masked = mask(text, allow);
    const at = (start: number, end: number): string => text.slice(start, end);

    for (const { pattern, instead } of terms) {
      for (const [start, end] of spansOf(masked, pattern)) {
        push({
          check: "text",
          rule: "text.forbidden",
          message: `Yasak terim "${at(start, end)}"${instead === undefined ? "" : `; yerine: ${instead}`}`,
          target: `${where}: ${text}`,
        });
      }
    }

    if (technical) {
      // A trace is reported by the first rule that sees it: "workOrder.title" is a raw key, not
      // also a camel-case code.
      const chars = masked.split("");
      for (const { rule, message, find, except } of TECHNICAL_RULES) {
        for (const [start, end] of regexSpans(chars.join(""), find)) {
          const value = at(start, end).trim();
          if (except?.test(value) === true) continue;
          chars.fill(" ", start, end);
          push({
            check: "text",
            rule,
            message: `${message} "${value}"`,
            target: `${where}: ${text}`,
          });
        }
      }
    }

    for (const { id, label, find, valid, example } of formats) {
      for (const [start, end] of regexSpans(masked, find)) {
        const value = at(start, end).trim();
        if (whole(valid).test(value)) continue;
        if (kind === "label" && id === "money" && NOTE.test(text)) continue;
        push({
          check: "format",
          rule: `format.${id}`,
          message: `${label} biçimi "${value}"; doğrusu: ${example}`,
          target: `${where}: ${text}`,
        });
      }
    }
  }
  return issues;
};

export type { TextIssue, TextScanOptions, TextUnit };
export default scanText;
