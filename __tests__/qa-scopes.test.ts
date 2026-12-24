import { afterEach, describe, expect, test, vi } from "vitest";

import { defineQa, qaScopes } from "../lib";

const screen = (name: string) => ({ name, open: { menu: name } });
const SCREENS = ["Bugün", "Müşteriler", "Servis"].map(screen);
const ENGINE = SCREENS.map(({ name }) => name);
const namesOf = (scope: { routes: { name: string }[] } | null) =>
  scope?.routes.map(({ name }) => name) ?? null;

afterEach(() => vi.unstubAllEnvs());

describe("qaScopes", () => {
  test("should read the engine's screens once and test the program's own in full", () => {
    const { shared, own, imports } = qaScopes({
      screens: SCREENS,
      own: ["Servis"],
      engine: ["Bugün", "Müşteriler"],
      ownImports: ["school.route"],
    });
    expect(shared).toEqual({
      routes: SCREENS.slice(0, 2),
      checks: ["tour"],
      viewports: [{ width: 1280, height: 800 }],
      themes: ["light"],
    });
    expect(own).toEqual({
      routes: SCREENS.slice(2),
      checks: ["tour", "typing", "buttons"],
    });
    expect(imports).toEqual(["school.route"]);
    const full = defineQa({ app: { name: "x", surface: "desktop" }, ...own });
    expect(full.viewports).toHaveLength(3);
    expect(full.themes).toEqual(["light", "dark"]);
  });

  test("should give no empty scope, which would tour the menu by itself", () => {
    const none = qaScopes({ screens: SCREENS, own: [], engine: ENGINE });
    expect(none.own).toBeNull();
    expect(none.imports).toEqual([]);
    expect(qaScopes({ screens: SCREENS, own: ENGINE }).shared).toBeNull();
  });

  test.each([[true], [undefined]])(
    "should run everything in full when asked (isFull %s)",
    (isFull) => {
      vi.stubEnv("QA_FULL", isFull === undefined ? "1" : "");
      const scopes = qaScopes({ screens: SCREENS, own: [], isFull });
      expect(scopes.shared).toBeNull();
      expect(namesOf(scopes.own)).toEqual(["Bugün", "Müşteriler", "Servis"]);
      expect(scopes.imports).toBeUndefined();
    }
  );

  test("should let a program say no to QA_FULL", () => {
    vi.stubEnv("QA_FULL", "1");
    const scopes = qaScopes({
      screens: SCREENS,
      own: [],
      engine: ENGINE,
      isFull: false,
    });
    expect(namesOf(scopes.shared)).toHaveLength(3);
  });

  test("should refuse a name no screen has, in full too, so a renamed screen is not left out", () => {
    for (const isFull of [false, true])
      expect(() =>
        qaScopes({ screens: SCREENS, own: ["Servis", "Güzergâh"], isFull })
      ).toThrow('no screen is named "Güzergâh"; the screens are Bugün');
  });

  test("should refuse an empty list and two screens of one name", () => {
    expect(() => qaScopes({ screens: [], own: [] })).toThrow("must list");
    expect(() =>
      qaScopes({ screens: [...SCREENS, screen("Bugün")], own: [] })
    ).toThrow('two screens are named "Bugün"');
  });

  describe("against what the engine's window tests", () => {
    const screens = [
      { ...screen("Danışanlar"), tabs: ["Tümü"] },
      {
        ...screen("Danışan"),
        tabs: ["Ekler"],
        dialogs: [{ name: "Sil", open: async () => undefined }],
      },
    ];
    const engine = [
      "Hastalar",
      "Hastalar › Tümü",
      "Danışan",
      "Danışan › Ekler",
    ];
    const sameAs = { Danışanlar: "Hastalar" };

    test("should refuse a shared screen, tab or dialog nobody tests in full", () => {
      expect(() =>
        qaScopes({ screens, own: [], engine, sameAs, isFull: false })
      ).toThrow('does not test "Danışan › Sil" in full');
      expect(() => qaScopes({ screens, own: [], engine })).toThrow(
        'does not test "Danışanlar", "Danışanlar › Tümü", "Danışan › Sil" in full'
      );
    });

    test("should refuse to narrow the run without the engine's list", () => {
      expect(() => qaScopes({ screens, own: [] })).toThrow("`engine` must be");
    });

    test("should pass once the program owns it, or says what the engine calls it", () => {
      expect(
        namesOf(qaScopes({ screens, own: ["Danışan"], engine, sameAs }).shared)
      ).toEqual(["Danışanlar"]);
      const renamed = { ...sameAs, "Danışan › Sil": "Danışan › Kaldır" };
      expect(
        qaScopes({
          screens,
          own: [],
          engine: [...engine, "Danışan › Kaldır"],
          sameAs: renamed,
        }).own
      ).toBeNull();
    });

    test("should refuse a renaming of or to a screen that is not there", () => {
      const wrong = { Danışanlar: "Hasta listesi", Üye: "Hastalar" };
      expect(() =>
        qaScopes({ screens, own: [], engine, sameAs: wrong })
      ).toThrow('"Danışanlar" → "Hasta listesi", "Üye" → "Hastalar"');
    });
  });
});
