import { afterAll, describe, expect, test } from "vitest";

import { qaFolder, removeQaFolders } from "../lib";
import {
  definitionChanges,
  definitionMarks,
  sourceChanges,
} from "../lib/helpers/program-changes.helper";
import { thinFile, writeProgram } from "./support/thin-program";

afterAll(removeQaFolders);

const PAGE = "src/renderer/src/main.tsx";
const DATA = "src/main/workers/data.ts";
const SECTOR = "src/shared/program/crm.sector.ts";
const BUILD = "electron.vite.config.ts";
/** Its changes with one piece of one file otherwise. */
const changesOf = (path: string, from: string, to: string): string[] => {
  const text = thinFile(path);
  expect(text).toContain(from);
  return sourceChanges(
    writeProgram(qaFolder(), { [path]: text.replace(from, to) })
  );
};

describe("sourceChanges", () => {
  test("should find nothing in a program that only names its engine", () => {
    expect(sourceChanges(writeProgram(qaFolder()))).toEqual([]);
  });

  test.each([
    ["another engine", "src/main/index.ts", "engine-sales-crm", "engine-x"],
    [
      "other options",
      "src/main/index.ts",
      "crmProgramOptions(",
      "xProgramOptions(",
    ],
    ["a comment", BUILD, "// The build", "// Our build"],
    [
      "another title",
      "src/renderer/index.html",
      "Han Dijit CRM",
      "Han Dijit X",
    ],
    [
      "the engine's sample",
      DATA,
      "readDocumentCss() }",
      "readDocumentCss(), sector: { sample: X } }",
    ],
    [
      "words",
      SECTOR,
      "glyph: PRODUCT_GLYPH,",
      "glyph: PRODUCT_GLYPH, terms: { a: 'b' },",
    ],
  ])("should take %s for no change", (_, path, from, to) => {
    expect(changesOf(path, from, to)).toEqual([]);
  });

  test.each([
    ["src/renderer/src/sector/PlanTab.tsx"],
    ["src/renderer/src/extra.css"],
    ["src/main/sector/setup.ts"],
    ["src/shared/program/reports.ts"],
  ])("should name a file of the program's own: %s", (path) => {
    expect(sourceChanges(writeProgram(qaFolder(), { [path]: "1" }))).toEqual([
      path,
    ]);
  });

  test.each([
    [
      "a tab or page handed to the engine",
      PAGE,
      " bridge=",
      " slots={SLOTS} bridge=",
    ],
    [
      "code beside the page's element",
      PAGE,
      "createRoot(document",
      "document.title = 'x';\ncreateRoot(document",
    ],
    [
      "an element around the program",
      PAGE,
      "<StrictMode>",
      "<StrictMode><Banner />",
    ],
    [
      "an import that runs by itself",
      PAGE,
      "import '@/styles.css';",
      "import '@/styles.css';\nimport '@/faults';",
    ],
    [
      "a style of its own",
      "src/renderer/src/styles.css",
      "@import",
      ".x { color: red }\n@import",
    ],
    [
      "a setup of its own",
      DATA,
      "readDocumentCss() }",
      "readDocumentCss(), sector: { setup: X } }",
    ],
    [
      "a data import of its own",
      DATA,
      "import { readDoc",
      "import '@main/x';\nimport { readDoc",
    ],
    [
      "a channel in the preload",
      "src/preload/index.ts",
      "Bridge();",
      "Bridge();\nmore();",
    ],
    [
      "code beside the definition",
      SECTOR,
      "export const PROGRAM",
      "run();\nexport const PROGRAM",
    ],
    [
      "code beside the names",
      "src/shared/program/program.constants.ts",
      "export const PRODUCT_NAME",
      "run();\nexport const PRODUCT_NAME",
    ],
    [
      "an import beside the names",
      "src/shared/program/program.constants.ts",
      "export const PRODUCT_NAME",
      "import '@/x';\nexport const PRODUCT_NAME",
    ],
    [
      "another start",
      "src/main/index.ts",
      "startProgram({",
      "startProgram({ menu: [],",
    ],
    [
      "another end of a failed start",
      "src/main/index.ts",
      ".catch(endFailedStart(PRODUCT_NAME))",
      ".catch(() => app.exit(1))",
    ],
    [
      "another import of the start",
      "src/main/index.ts",
      "import electronUpdater",
      "import '@main/x';\nimport electronUpdater",
    ],
    [
      "another page",
      "src/renderer/index.html",
      "</body>",
      "<script></script></body>",
    ],
    [
      "another build",
      BUILD,
      "logLevel: 'error',",
      "logLevel: 'error', plugins: [x()],",
    ],
  ])("should name the file with %s", (_, path, from, to) => {
    expect(changesOf(path, from, to)).toEqual([
      `${path} şablondakiyle aynı değil`,
    ]);
  });

  test("should not take sources it cannot find for a program without changes", () => {
    expect(sourceChanges(qaFolder())).toEqual([
      "src/main/index.ts yok",
      "src/renderer/index.html yok",
      `${BUILD} yok`,
      `${PAGE} yok`,
      "src/renderer/src/styles.css yok",
      `${DATA} yok`,
      "src/preload/index.ts yok",
      "src/shared/program/….sector.ts yok",
      "src/shared/program/program.constants.ts yok",
    ]);
  });
});

describe("definitionChanges", () => {
  const program = {
    id: "crm",
    name: "CRM",
    glyph: "crm",
    terms: { client: "Müşteri" },
    menu: ["today"],
    formats: [/a/],
    sector: undefined,
    term: () => "x",
  };
  const marks = definitionMarks(program);

  test("should mark the parts, without the words, the functions and what is not given", () => {
    expect(Object.keys(marks)).toEqual(["menu", "formats"]);
  });

  test("should take another name and other words for no change", () => {
    const named = { ...program, id: "x", name: "X", glyph: "y", terms: {} };
    expect(definitionChanges(named, marks)).toEqual([]);
  });

  test("should name a part that is other, more or gone", () => {
    const { menu, ...rest } = program;
    expect(
      definitionChanges({ ...rest, formats: [/b/], fields: [menu] }, marks)
    ).toEqual([
      "program tanımı: formats",
      "program tanımı: fields",
      "program tanımı: menu",
    ]);
  });
});
