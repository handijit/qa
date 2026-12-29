/** A Turkish number as it is stored: "+905321112233", "+90 532 …". Another country's is as it is. */
const RAW_PHONE = /(?<![\d+])\+90(?:[\s().-]*\d){10}(?!\d)/gu;

/** The Turkish numbers of a text still written as they are stored, each once. */
const rawPhonesOf = (text: string): string[] => [
  ...new Set(text.match(RAW_PHONE)),
];

/** What a page of HTML shows: a link's address (`wa.me`), a style and a script are no text of it. */
const shownIn = (html: string): string =>
  html
    .replace(/<(style|script|head)\b[\s\S]*?<\/\1\s*>/giu, " ")
    .replace(/<[^>]*>/gu, " ");

/** The texts of a spreadsheet's cells. */
const cellsOf = async (bytes: Uint8Array): Promise<string> => {
  const { readSpreadsheet } = await import("@handijitcom/data/sheet");
  // An Excel file is a ZIP ("PK"); a CSV is read by its own name.
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const read = readSpreadsheet(bytes, isZip ? "output.xlsx" : "output.csv");
  if (!read.ok) throw new Error("rawPhones: the bytes are no spreadsheet");
  return read.sheets
    .flatMap(({ rows }) => rows.map((row) => row.join("\n")))
    .join("\n");
};

/**
 * The Turkish numbers an output still writes as they are stored ("+905321112233" for
 * "0532 111 22 33") (3.27): a printed page's HTML, which its PDF is made from, or the bytes of an
 * Excel or CSV file. An e-invoice's XML writes them so by rule: it is not for this.
 */
const rawPhones = async (output: string | Uint8Array): Promise<string[]> =>
  rawPhonesOf(
    typeof output === "string" ? shownIn(output) : await cellsOf(output)
  );

export { rawPhonesOf };
export default rawPhones;
