import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** A program's definition as its engine's `define…Program` returned it. */
type ProgramDefinition = Readonly<Record<string, unknown>>;

/**
 * What of a definition is words only: they change no button, field or screen, and the two looks of
 * the brief tour show whether they fit.
 */
const WORDS: ReadonlySet<string> = new Set(["id", "name", "glyph", "terms"]);

const hashOf = (value: unknown): string =>
  createHash("sha256")
    .update(
      JSON.stringify(value, (_, inner: unknown) =>
        inner instanceof RegExp ? String(inner) : inner
      )
    )
    .digest("hex")
    .slice(0, 16);

/**
 * A definition as a mark for each of its parts, but the words. Functions are left out: the engine
 * makes them from the parts beside them.
 */
const definitionMarks = (program: ProgramDefinition): Record<string, string> =>
  Object.fromEntries(
    Object.entries(program)
      .filter(([, value]) => value !== undefined && typeof value !== "function")
      .filter(([part]) => !WORDS.has(part))
      .map(([part, value]) => [part, hashOf(value)])
  );

const COMMENTS = /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)\/\/.*$/gm;
const IMPORT = /^import\s(?:[^;'"]*?\sfrom\s)?["']([^"']+)["'];$/gm;
const ENGINE = String.raw`@handijitcom\/engine-[\w-]+`;
const SECTOR = String.raw`@shared\/program\/[\w-]+\.sector`;

/**
 * A program that only names its engine is these files and nothing more, each one known: its whole
 * text (`body`, without comments and imports, on one line) and what it may import.
 */
const PLAIN: readonly {
  /** What it is called when it is not there. */
  readonly name: string;
  readonly file: RegExp;
  readonly body: RegExp;
  readonly imports?: RegExp;
}[] = [
  {
    name: "src/renderer/src/main.tsx",
    file: /^src\/renderer\/src\/main\.tsx$/,
    body: /^createRoot\(document\.getElementById\(["']root["']\) as HTMLElement\)\.render\( ?<StrictMode> ?<\w+Program(?: (?:program|bridge)=\{[^{}]*\})+ ?\/> ?<\/StrictMode>,? ?\);$/,
    imports: new RegExp(
      `^(?:react|react-dom/client|@handijitcom/(?:app-kit|electron/renderer)|${ENGINE}/react|@/styles\\.css|${SECTOR})$`
    ),
  },
  {
    name: "src/renderer/src/styles.css",
    file: /^src\/renderer\/src\/styles\.css$/,
    body: new RegExp(`^@import ["']${ENGINE}/styles\\.css["'];$`),
  },
  {
    name: "src/main/workers/data.ts",
    file: /^src\/main\/workers\/data\.ts$/,
    body: /^serveDataProcess\( ?process\.parentPort, ?create\w+DataHost\(\{(?: ?(?:program: \w+|stylesheet: readDocumentCss\(\)|sector: \{ ?sample: \w+,? ?\}),?)+ ?\}\),? ?\);$/,
    imports: new RegExp(
      `^(?:@handijitcom/(?:data/electron|print/node)|${ENGINE}/sqlite|${SECTOR})$`
    ),
  },
  {
    name: "src/preload/index.ts",
    file: /^src\/preload\/index\.ts$/,
    body: /^expose\w+ProgramBridge\(\);$/,
    imports: new RegExp(`^${ENGINE}/preload$`),
  },
  {
    name: "src/shared/program/….sector.ts",
    file: /^src\/shared\/program\/[\w-]+\.sector\.ts$/,
    body: /^export const PROGRAM = define\w+Program\(\{(?:[^{}()]|terms: \{[^{}()]*\})*\}\);$/,
    imports: new RegExp(`^(?:${ENGINE}|@shared/program/program\\.constants)$`),
  },
  {
    name: "src/shared/program/program.constants.ts",
    file: /^src\/shared\/program\/program\.constants\.ts$/,
    body: /^(?:export const PRODUCT_(?:SLUG|NAME|GLYPH) = (?:'[^']*'|"[^"]*"); ?)+$/,
  },
];

/**
 * The files too long to describe, which every such program shares to the letter but for its names: the
 * mark of their code. When the standard changes one, its new mark is written here; until then the
 * programs test everything.
 */
const SHARED: Readonly<Record<string, string>> = {
  "src/main/index.ts": "66a6ce5681404613",
  "src/renderer/index.html": "b6f7f4040d247f1b",
  "electron.vite.config.ts": "25c4dd3effcf5ed2",
};

const codeOf = (path: string): string =>
  readFileSync(path, "utf8").replace(COMMENTS, "");
const inOneLine = (code: string): string => code.replace(/\s+/g, " ").trim();

/** The file's mark, the same for every engine and program: their names and the order of imports out. */
const markOf = (path: string): string => {
  const code = codeOf(path)
    .replaceAll(new RegExp(ENGINE, "g"), "engine")
    .replaceAll(new RegExp(SECTOR, "g"), "sector")
    .replaceAll(/\b\w+ProgramOptions\b/g, "options")
    .replace(/<title>[^<]*<\/title>/, "<title>");
  const imports = [...code.matchAll(IMPORT)].map(([line]) => inOneLine(line));
  return hashOf([imports.sort(), inOneLine(code.replace(IMPORT, ""))]);
};

const filesOf = (root: string): string[] =>
  existsSync(join(root, "src"))
    ? (readdirSync(join(root, "src"), { recursive: true }) as string[])
        .map((file) => `src/${file.replaceAll("\\", "/")}`)
        .filter((file) => statSync(join(root, file)).isFile())
    : [];

/**
 * Where a program's sources may change or extend its engine's screens. Only what is known to change
 * nothing passes; any other file or text is named. Which screens it touches cannot be read from the
 * sources, so the program that has one tests all of them.
 */
const sourceChanges = (root: string): string[] => {
  const files = [...filesOf(root), "electron.vite.config.ts"];
  const missing = [
    ...Object.keys(SHARED).filter((file) => !existsSync(join(root, file))),
    ...PLAIN.filter(({ file }) => !files.some((name) => file.test(name))).map(
      ({ name }) => name
    ),
  ].map((file) => `${file} yok`);
  const changed = files
    .filter((name) => existsSync(join(root, name)))
    .flatMap((name) => {
      const mark = SHARED[name];
      if (mark !== undefined)
        return markOf(join(root, name)) === mark
          ? []
          : [`${name} şablondakiyle aynı değil`];
      const plain = PLAIN.find(({ file }) => file.test(name));
      if (plain === undefined) return [name];
      const code = codeOf(join(root, name));
      const isPlain =
        plain.body.test(inOneLine(code.replace(IMPORT, ""))) &&
        [...code.matchAll(IMPORT)].every(
          ([, from = ""]) => plain.imports?.test(from) === true
        );
      return isPlain ? [] : [`${name} şablondakiyle aynı değil`];
    });
  return [...missing, ...changed];
};

/** The parts of the definition that are not as the engine's window was tested with. */
const definitionChanges = (
  program: ProgramDefinition,
  tested: Readonly<Record<string, string>>
): string[] => {
  const marks = definitionMarks(program);
  return [...new Set([...Object.keys(marks), ...Object.keys(tested)])]
    .filter((part) => marks[part] !== tested[part])
    .map((part) => `program tanımı: ${part}`);
};

export type { ProgramDefinition };
export { definitionChanges, definitionMarks, sourceChanges };
