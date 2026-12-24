import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, afterEach, describe, expect, test, vi } from "vitest";

import { defineQa, qaFolder, qaScopes, removeQaFolders } from "../lib";
import type { QaScope, ScreenList } from "../lib";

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
const LIST: ScreenList = {
  engine: REF,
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
const namesOf = (scope: QaScope | null) =>
  scope?.routes.map(({ name }) => name) ?? null;

afterEach(() => vi.unstubAllEnvs());
afterAll(removeQaFolders);

describe("qaScopes", () => {
  test("should open the engine's screens once and test the program's own in full", () => {
    const { brief, tour, typing, buttons, imports } = qaScopes({
      screens: SCREENS,
      own: ["Servis"],
      engine: install(),
    });
    expect(brief).toEqual({
      routes: SCREENS.slice(0, 2),
      checks: ["tour"],
      viewports: [{ width: 1280, height: 800 }],
      themes: ["light"],
      testedHere: [],
    });
    const routes = SCREENS.slice(2);
    expect(tour).toEqual({ routes, checks: ["tour"], testedHere: [] });
    expect(typing).toEqual({ routes, checks: ["typing"], testedHere: [] });
    expect(buttons).toEqual({ routes, checks: ["buttons"], testedHere: [] });
    expect(imports).toEqual({ except: LIST.imports });
    const full = defineQa({ app: { name: "x", surface: "desktop" }, ...tour });
    expect(full.viewports).toHaveLength(3);
    expect(full.themes).toEqual(["light", "dark"]);
  });

  test("should test in full a screen of the engine that the program changes", () => {
    const { brief, ...full } = qaScopes({
      screens: SCREENS.slice(0, 2),
      own: ["Müşteri"],
      engine: install(),
    });
    expect(namesOf(brief)).toEqual(["Bugün"]);
    for (const scope of [full.tour, full.typing, full.buttons]) {
      expect(namesOf(scope)).toEqual(["Müşteri"]);
      expect(scope?.testedHere).toEqual([]);
    }
  });

  test("should test a screen the engine lacks here, and say so", () => {
    const { brief, tour, buttons } = qaScopes({
      screens: SCREENS,
      own: [],
      engine: install(),
    });
    expect(namesOf(brief)).toEqual(["Bugün", "Müşteri"]);
    expect(namesOf(tour)).toEqual(["Servis"]);
    expect(tour?.testedHere).toEqual(["Servis"]);
    expect(buttons?.testedHere).toEqual(["Servis"]);
  });

  test("should judge each phase apart", () => {
    const { brief, tour, typing, buttons } = qaScopes({
      screens: SCREENS.slice(0, 2),
      own: [],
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
      const { brief, tour } = qaScopes({
        screens: SCREENS.slice(0, 2),
        own: [],
        engine: install({ tour: ENGINE.filter((name) => name !== missing) }),
      });
      expect(namesOf(brief)).toEqual(["Bugün"]);
      expect(namesOf(tour)).toEqual(["Müşteri"]);
      expect(tour?.testedHere).toEqual([missing]);
    }
  );

  test("should bring in the kinds the program changes, and those the engine did not", () => {
    const { imports } = qaScopes({
      screens: SCREENS,
      own: [],
      engine: install(),
      ownImports: ["party.account", "school.route"],
    });
    expect(imports).toEqual({ except: ["sales.deal"] });
  });

  test.each<[string, Partial<ScreenList> | null]>([
    ["no list", null],
    ["a list of another version", { engine: { ...REF, version: "1.0.3" } }],
    ["a list of another engine", { engine: { ...REF, name: "engine-y" } }],
  ])("should run everything in full with %s", (_, list) => {
    const scopes = qaScopes({
      screens: SCREENS,
      own: ["Servis"],
      engine: install(list),
    });
    expect(scopes.brief).toBeNull();
    for (const phase of [scopes.tour, scopes.typing, scopes.buttons]) {
      expect(namesOf(phase)).toEqual(NAMES);
      expect(phase?.testedHere).toEqual(ENGINE);
    }
    expect(scopes.imports).toEqual({ except: [] });
  });

  test("should read the list an engine's first program wrote", () => {
    const engine = install({}, "oto.json");
    const options = { screens: SCREENS.slice(0, 2), own: [], engine };
    expect(qaScopes(options).brief).toBeNull();
    const list = join(engine, "oto.json");
    expect(qaScopes({ ...options, list }).tour).toBeNull();
  });

  test.each([[true], [undefined]])(
    "should run everything in full when asked (isFull %s)",
    (isFull) => {
      vi.stubEnv("QA_FULL", isFull === undefined ? "1" : "");
      const scopes = qaScopes({
        screens: SCREENS,
        own: [],
        engine: install(),
        isFull,
      });
      expect(scopes.brief).toBeNull();
      expect(namesOf(scopes.buttons)).toEqual(NAMES);
      expect(scopes.buttons?.testedHere).toEqual([]);
      expect(scopes.imports).toEqual({ except: [] });
    }
  );

  test("should let a program say no to QA_FULL", () => {
    vi.stubEnv("QA_FULL", "1");
    const { brief } = qaScopes({
      screens: SCREENS,
      own: [],
      engine: install(),
      isFull: false,
    });
    expect(namesOf(brief)).toHaveLength(2);
  });

  test("should refuse a name no screen has, so a renamed screen is not left out", () => {
    expect(() =>
      qaScopes({
        screens: SCREENS,
        own: ["Servis", "Güzergâh"],
        engine: install(),
      })
    ).toThrow('no screen is named "Güzergâh"; the screens are Bugün');
  });

  test("should refuse an empty list and two screens of one name", () => {
    const engine = install();
    expect(() => qaScopes({ screens: [], own: [], engine })).toThrow(
      "must list"
    );
    expect(() =>
      qaScopes({ screens: [...SCREENS, screen("Bugün")], own: [], engine })
    ).toThrow('two screens are named "Bugün"');
  });
});
