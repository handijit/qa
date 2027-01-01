// The technical traces of TASARIM.md section 9 that no screen may show, whatever the product.

/** A built-in text rule. */
type TechnicalRule = {
  /** The rule id. */
  rule: string;
  /** What the report says before the matched text. */
  message: string;
  /** Finds the trace (global). */
  find: RegExp;
  /** A match that is not a trace after all (a domain, a file name). */
  except?: RegExp;
};

const B = "(?<![\\p{L}\\p{N}_])";
const E = "(?![\\p{L}\\p{N}_])";

// In order: a match is masked for the rules after it, so the longest reading comes first.
const TECHNICAL_RULES: readonly TechnicalRule[] = [
  {
    rule: "text.english",
    message: "İngilizce ya da sistem iletisi",
    find: new RegExp(
      [
        `${B}(?:Error|Exception|TypeError|ReferenceError|SyntaxError|RangeError|Failed to fetch|Network ?Error|Internal Server Error|Not Found|Unauthorized|Forbidden|Bad Request|Something went wrong|Request failed|Cannot read propert(?:y|ies)(?: of (?:null|undefined))?|is not a function|is not defined|Unexpected token|ECONNREFUSED|ENOENT|ETIMEDOUT|SQLITE_[A-Z]+|Loading|Submit|Cancel|Save|Delete|Edit|Settings|Search|Close|Back|Next|Yes|OK)${E}`,
        "status code \\d{3}",
        "HTTP(?:/\\d(?:\\.\\d)?)? \\d{3}",
        "\\bat [\\w$.<>]+ \\(?[^\\s)]*:\\d+:\\d+\\)?",
      ].join("|"),
      "gu"
    ),
  },
  {
    rule: "text.raw-key",
    message: "Çevrilmemiş metin anahtarı",
    find: new RegExp(
      `(?<![\\p{L}\\p{N}_.@/])[a-z][a-zA-Z0-9_]+(?:\\.[a-z][a-zA-Z0-9_]+)+(?![\\p{L}\\p{N}_.@/])`,
      "gu"
    ),
    except:
      /\.(?:com|net|org|tr|io|app|dev|gov|edu|html?|pdf|png|jpe?g|svg|webp|xlsx?|csv|txt|json|zip)$/iu,
  },
  {
    rule: "text.raw-value",
    message: "Ham değer",
    find: new RegExp(
      `${B}(?:undefined|null|NaN|true|false|Infinity|Invalid Date)${E}|\\[object [A-Za-z]+\\]|\\{\\{|\\}\\}`,
      "gu"
    ),
  },
  {
    rule: "text.id-code",
    message: "Teknik kod",
    find: new RegExp(
      [
        "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}",
        `${B}(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\\d)[0-9a-f]{16,}${E}`,
        `${B}[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+${E}`,
        `${B}[a-z][a-z0-9]*(?:_[a-z0-9]+)+${E}`,
        `${B}[a-z]+[A-Z][a-zA-Z0-9]*${E}`,
        `${B}ID${E}`,
      ].join("|"),
      "gu"
    ),
    // A unit of measure with a lower-case prefix is a word, not a camel-case code: a kombi's
    // "24 kW", a battery's "mAh", a pressure's "kPa".
    except:
      /^(?:kW|kWh|kVA|kVAr|kV|mA|mAh|mV|mW|kHz|kPa|hPa|dB|pH|mmHg|dL|mL|mIU)$/u,
  },
  {
    rule: "text.report-code",
    message: "Kodlu ad",
    // Not a part of a UUID in capitals, an e-document's ETTN: its parts are random.
    find: /(?<![\p{L}\p{N}]|[0-9A-F]{4}-)[A-Z]{1,3}\d{1,3}\s*[·:–-]\s*(?=\p{L})/gu,
  },
];

export type { TechnicalRule };
export { TECHNICAL_RULES };
