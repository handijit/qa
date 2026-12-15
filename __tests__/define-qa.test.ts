import { describe, expect, test, vi } from "vitest";

import DEFAULT_TERMS from "../lib/modules/default-terms";
import DEFAULT_VIEWPORTS from "../lib/modules/default-viewports";
import defineQa from "../lib/modules/define-qa";
import type { QaDefinition, QaPage } from "../lib/types";

const app = { name: "Oto Servis", surface: "desktop" } as const;

describe("defineQa", () => {
  test("should fill in the TASARIM defaults", () => {
    const config = defineQa({ app });
    expect(config.viewports).toEqual(DEFAULT_VIEWPORTS.desktop);
    expect(config.themes).toEqual(["light", "dark"]);
    expect(config.terms).toEqual(DEFAULT_TERMS);
    // No menu limit (owner, 15 Dec 2026): the config has no menu count.
    expect(config.rules).not.toHaveProperty("menuMax");
    expect(config.rules).not.toHaveProperty("menuExtras");
    expect(config.buttons.maxPerScreen).toBe(40);
    expect(config.discover).toEqual({ links: false, menu: true, max: 40 });
    expect(config.diff).toBeNull();
    expect(config.failOn).toBe("low");
    expect(config.routes).toEqual([]);
    expect(config.tasks).toEqual([]);
    expect(config.severity).toEqual({});
    expect(config.targets).toEqual({});
    expect(config.genericVerbs).toContain("Aç");
    expect(defineQa({ app, genericVerbs: ["Bak"] }).genericVerbs).toEqual([
      "Bak",
    ]);
    expect(
      config.buttons.skip.some(
        (pattern) => typeof pattern !== "string" && pattern.test("Çıkış")
      )
    ).toBe(true);
  });

  test("should take the web size set, with the phone", () => {
    expect(
      defineQa({ app: { ...app, surface: "web" } }).viewports
    ).toContainEqual({ width: 390, height: 844 });
  });

  test("should keep what the definition gives", () => {
    const route = { name: "Bugün", open: "/" };
    const config = defineQa({
      app,
      routes: [route],
      viewports: [{ width: 800, height: 600 }],
      themes: ["dark"],
      rules: { bottomBarMax: 5 },
      buttons: { maxPerScreen: 3 },
      discover: { links: false },
      diff: { baseline: "base" },
      severity: { "diff.pixels": "high" },
      failOn: "high",
      tasks: [
        {
          name: "t",
          budget: { clicks: 3, keys: 0 },
          run: async () => undefined,
        },
      ],
    });
    expect(config.routes).toEqual([route]);
    expect(config.rules.bottomBarMax).toBe(5);
    expect(config.buttons.maxPerScreen).toBe(3);
    expect(config.discover).toEqual({ links: false, menu: false, max: 40 });
    expect(config.diff).toEqual({
      baseline: "base",
      tolerance: 16,
      maxRatio: 0.001,
    });
    expect(config.themes).toEqual(["dark"]);
    expect(config.failOn).toBe("high");
  });

  test("should set the theme by media query and data-theme, and the size by the viewport", async () => {
    const config = defineQa({ app });
    const evaluate = vi.fn(async (fn: (arg: string) => void, arg: string) =>
      fn(arg)
    );
    const page = {
      emulateMedia: vi.fn(async () => undefined),
      evaluate,
      setViewportSize: vi.fn(async () => undefined),
    };
    const setAttribute = vi.fn();
    vi.stubGlobal("document", { documentElement: { setAttribute } });
    await config.app.setTheme(page as unknown as QaPage, "dark");
    expect(page.emulateMedia).toHaveBeenCalledWith({ colorScheme: "dark" });
    expect(setAttribute).toHaveBeenCalledWith("data-theme", "dark");
    await config.app.setViewport(page as unknown as QaPage, {
      width: 1280,
      height: 800,
    });
    expect(page.setViewportSize).toHaveBeenCalledWith({
      width: 1280,
      height: 800,
    });
  });

  test.each<[string, QaDefinition]>([
    ["app.name", { app: { ...app, name: " " } }],
    ["app.name", { app: undefined as unknown as QaDefinition["app"] }],
    ["app.surface", { app: { ...app, surface: "mobile" as "web" } }],
  ])("should reject a missing or wrong %s", (_, definition) => {
    expect(() => defineQa(definition)).toThrow(TypeError);
  });

  test.each<[string, Partial<QaDefinition>]>([
    ["no viewports", { viewports: [] }],
    ["a fractional size", { viewports: [{ width: 1280.5, height: 800 }] }],
    ["a zero height", { viewports: [{ width: 1280, height: 0 }] }],
    ["no themes", { themes: [] }],
    ["an unknown theme", { themes: ["blue" as "dark"] }],
    [
      "two routes with one name",
      {
        routes: [
          { name: "A", open: "/" },
          { name: "A", open: "/a" },
        ],
      },
    ],
    [
      "a negative click budget",
      {
        tasks: [
          { name: "t", budget: { clicks: -1 }, run: async () => undefined },
        ],
      },
    ],
    [
      "a fractional key budget",
      {
        tasks: [
          {
            name: "t",
            budget: { clicks: 1, keys: 1.5 },
            run: async () => undefined,
          },
        ],
      },
    ],
    ["an unknown failOn", { failOn: "minor" as "low" }],
  ])("should reject %s", (_, extra) => {
    expect(() => defineQa({ app, ...extra })).toThrow(RangeError);
  });
});
