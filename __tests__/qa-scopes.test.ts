import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, afterEach, describe, expect, test, vi } from "vitest";

import { defineQa, qaFolder, qaScopes, removeQaFolders } from "../lib";
import type { QaScope, ScreenList } from "../lib";
import { definitionMarks } from "../lib/helpers/program-changes.helper";
import { writeProgram } from "./support/thin-program";

const screen = (name: string) => ({ name, open: { menu: name } });
const SCREENS = [
  screen("Bugün"),
  {
    ...screen("Müşteri"),
    tabs: ["Ekler"],
    dialogs: [{ name: "Sil", open: async () => undefined }],
  },
  screen("Servis"),
];
const NAMES = SCREENS.map(({ name }) => name);
const ENGINE = ["Bugün", "Müşteri", "Müşteri › Ekler", "Müşteri › Sil"];
const REF = { name: "@handijitcom/engine-x", version: "1.0.4" };
type Options = Partial<Parameters<typeof qaScopes>[0]>;
const PROGRAM = { id: "crm", name: "CRM", menu: ["today"] };
const LIST: ScreenList = {
  engine: REF,
  program: definitionMarks(PROGRAM),
  tour: ENGINE,
  typing: ENGINE,
  buttons: ENGINE,
  imports: ["party.account", "sales.deal"],
};

/** An installed engine, with the list it ships. */
const install = (
  list: Partial<ScreenList> | null = {},
  file = "qa-screens.json"
): string => {
  const folder = join(qaFolder(), "engine");
  mkdirSync(folder);
  writeFileSync(join(folder, "package.json"), JSON.stringify(REF));
  if (list !== null)
    writeFileSync(join(folder, file), JSON.stringify({ ...LIST, ...list }));
  return folder;
};
const scopesOf = (options: Options = {}) =>
  qaScopes({
    screens: SCREENS,
    program: PROGRAM,
    engine: install(),
    root: writeProgram(qaFolder()),
    ...options,
  });
const namesOf = (scope: QaScope | null) =>
  scope?.routes.map(({ name }) => name) ?? null;

afterEach(() => vi.unstubAllEnvs());
afterAll(removeQaFolders);

describe("qaScopes", () => {
  test("should see again what the engine's window tested, and test the rest in full", () => {
    const { brief, tour, typing, buttons, imports } = scopesOf();
    expect(brief).toEqual({
      routes: SCREENS.slice(0, 2),
      checks: ["tour"],
      looks: [
        { viewport: { width: 1280, height: 800 }, theme: "light" },
        { viewport: { width: 1920, height: 1080 }, theme: "dark" },
      ],
      testedHere: [],
    });
    const routes = SCREENS.slice(2);
    const testedHere = ["Servis"];
    expect(tour).toEqual({ routes, checks: ["tour"], testedHere });
    expect(typing).toEqual({ routes, checks: ["typing"], testedHere });
    expect(buttons).toEqual({ routes, checks: ["buttons"], testedHere });
    expect(imports).toEqual({ except: LIST.imports });
    const app = { name: "x", surface: "desktop" as const };
    expect(defineQa({ app, ...tour }).looks).toHaveLength(6);
    expect(defineQa({ app, ...brief }).looks).toEqual(brief?.looks);
  });

  test("should judge each phase apart", () => {
    const { brief, tour, typing, buttons } = scopesOf({
      screens: SCREENS.slice(0, 2),
      engine: install({ typing: [], buttons: ["Bugün"] }),
    });
    expect(namesOf(brief)).toEqual(["Bugün", "Müşteri"]);
    expect(tour).toBeNull();
    expect(namesOf(typing)).toEqual(["Bugün", "Müşteri"]);
    expect(typing?.testedHere).toEqual(ENGINE);
    expect(namesOf(buttons)).toEqual(["Müşteri"]);
  });

  test.each(["Müşteri › Ekler", "Müşteri › Sil"])(
    "should test the whole screen here when only %s is missing",
    (missing) => {
      const { brief, tour } = scopesOf({
        screens: SCREENS.slice(0, 2),
        engine: install({ tour: ENGINE.filter((name) => name !== missing) }),
      });
      expect(namesOf(brief)).toEqual(["Bugün"]);
      expect(namesOf(tour)).toEqual(["Müşteri"]);
      expect(tour?.testedHere).toEqual([missing]);
    }
  );

  test.each<[string, () => Options, string]>([
    [
      "there is no list",
      () => ({ engine: install(null) }),
      "motorun ekran listesi yok",
    ],
    [
      "the list is of another version",
      () => ({ engine: install({ engine: { ...REF, version: "1.0.3" } }) }),
      "liste @handijitcom/engine-x 1.0.3 için, kurulu motor @handijitcom/engine-x 1.0.4",
    ],
    [
      "the list is of another engine",
      () => ({ engine: install({ engine: { ...REF, name: "engine-y" } }) }),
      "liste engine-y 1.0.4 için, kurulu motor @handijitcom/engine-x 1.0.4",
    ],
    [
      "the program's definition is another",
      () => ({ program: { ...PROGRAM, menu: ["today", "service"] } }),
      "program motorun ekranlarını değiştiriyor (program tanımı: menu)",
    ],
    [
      "the program's sources add a screen",
      () => ({
        root: writeProgram(qaFolder(), { "src/renderer/src/Page.tsx": "1" }),
      }),
      "program motorun ekranlarını değiştiriyor (src/renderer/src/Page.tsx)",
    ],
    ["it is asked for", () => ({ isFull: true }), "istendi"],
  ])("should run everything in full, saying why, when %s", (_, change, why) => {
    const scopes = scopesOf(change());
    expect(scopes.brief).toBeNull();
    for (const phase of [scopes.tour, scopes.typing, scopes.buttons]) {
      expect(namesOf(phase)).toEqual(NAMES);
      expect(phase?.testedHere).toEqual([`Bütün ekranlar: ${why}`]);
    }
    expect(scopes.imports).toEqual({ except: [] });
  });

  test("should read the list an engine's first program wrote", () => {
    const engine = install({}, "oto.json");
    const screens = SCREENS.slice(0, 2);
    expect(scopesOf({ screens, engine }).brief).toBeNull();
    const list = join(engine, "oto.json");
    expect(scopesOf({ screens, engine, list }).tour).toBeNull();
  });

  test("should run everything in full under QA_FULL=1, unless the program says no", () => {
    vi.stubEnv("QA_FULL", "1");
    expect(scopesOf().brief).toBeNull();
    expect(namesOf(scopesOf({ isFull: false }).brief)).toHaveLength(2);
  });

  test("should read the program in the current folder unless told otherwise", () => {
    // This package's folder has no program in it.
    const { tour } = scopesOf({ root: undefined });
    expect(tour?.testedHere[0]).toContain("src/main/index.ts yok");
  });

  test("should refuse an empty list and two screens of one name", () => {
    expect(() => scopesOf({ screens: [] })).toThrow("must list");
    expect(() => scopesOf({ screens: [...SCREENS, screen("Bugün")] })).toThrow(
      'two screens are named "Bugün"'
    );
  });
});
