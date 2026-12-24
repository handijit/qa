import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

import {
  DEFAULT_VIEWPORTS,
  keepScreenList,
  qaFolder,
  removeQaFolders,
} from "../lib";
import type { CheckGroup, QaReport } from "../lib";

const SCREENS = ["Müşteri", "Müşteri › Sil"];
const report = (
  checks: CheckGroup[],
  {
    declared = SCREENS,
    sizes = DEFAULT_VIEWPORTS.desktop.length,
    themes = ["light", "dark"],
    exitCode = 0,
  }: {
    declared?: string[];
    sizes?: number;
    themes?: string[];
    exitCode?: 0 | 1;
  } = {}
): QaReport =>
  ({
    checks,
    declared,
    exitCode,
    screens: checks.includes("tour")
      ? declared.map((name) => ({
          name,
          shots: DEFAULT_VIEWPORTS.desktop
            .slice(0, sizes)
            .flatMap(({ width, height }) =>
              themes.map((theme) => ({
                viewport: `${String(width)}x${String(height)}`,
                theme,
                file: "",
              }))
            ),
        }))
      : [],
  }) as unknown as QaReport;
const full = [report(["tour"]), report(["buttons"]), report(["typing"])];

let file = "";
beforeEach(() => {
  file = join(qaFolder(), "qa-screens.json");
});
afterEach(() => vi.unstubAllEnvs());
afterAll(removeQaFolders);

describe("keepScreenList", () => {
  test("should write what passed runs tested in full, and then agree with it", () => {
    vi.stubEnv("QA_UPDATE", "1");
    keepScreenList(full, file);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(SCREENS);
    vi.stubEnv("QA_UPDATE", "");
    expect(() => keepScreenList(full, file)).not.toThrow();
  });

  test("should put the sizes and themes of several tours together", () => {
    writeFileSync(file, JSON.stringify(SCREENS));
    const tours = ["light", "dark"].map((theme) =>
      report(["tour"], { themes: [theme] })
    );
    expect(() =>
      keepScreenList([...tours, report(["buttons", "typing"])], file)
    ).not.toThrow();
  });

  test.each([
    [
      "a size",
      [report(["tour"], { sizes: 1 }), full[1], full[2]],
      "every size and theme",
    ],
    [
      "a theme",
      [report(["tour"], { themes: ["light"] }), full[1], full[2]],
      "every size and theme",
    ],
    ["the tour", [full[1], full[2]], "every size and theme"],
    ["the buttons", [full[0], full[2]], "every button"],
    ["the typing", [full[0], full[1]], "typing"],
    [
      "a passed run",
      [full[0], full[1], report(["typing"], { exitCode: 1 })],
      "typing",
    ],
  ])(
    "should refuse a list whose run lacks %s, and not write it",
    (_, runs, part) => {
      vi.stubEnv("QA_UPDATE", "1");
      expect(() => keepScreenList(runs as QaReport[], file)).toThrow(
        `not tested in full: "Müşteri" (${part}); "Müşteri › Sil" (${part})`
      );
      expect(existsSync(file)).toBe(false);
    }
  );

  test("should name what came and what went when the file is out of date", () => {
    expect(() => keepScreenList(full, file)).toThrow(
      "new: Müşteri, Müşteri › Sil; gone: none"
    );
    writeFileSync(file, JSON.stringify([...SCREENS, "Pano"]));
    expect(() => keepScreenList(full, file)).toThrow("new: none; gone: Pano");
  });

  test("should refuse no run at all", () => {
    expect(() => keepScreenList([], file)).toThrow("no screen at all");
  });
});
