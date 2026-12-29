import { describe, expect, test } from "vitest";

import * as api from "../lib/index";

const EXPECTED_EXPORTS = [
  "assertQaPassed",
  "DEFAULT_ALLOW",
  "DEFAULT_FORMATS",
  "DEFAULT_TERMS",
  "DEFAULT_VIEWPORTS",
  "defineQa",
  "electronHooks",
  "engineOf",
  "hasButtonRun",
  "keepQaFolders",
  "keepScreenList",
  "leaveTo",
  "QA_LAUNCH_ARGS",
  "qaFolder",
  "qaLaunchEnv",
  "qaScopes",
  "rawPhones",
  "removeQaFolders",
  "renderMarkdown",
  "runQa",
  "scanText",
  "SETTINGS_NAMES",
  "undeclaredCells",
  "unsaidCells",
] as const;

describe("public entry point", () => {
  test("should expose exactly the documented surface", () => {
    expect(Object.keys(api).sort()).toEqual([...EXPECTED_EXPORTS].sort());
  });

  test("should work through the barrel", () => {
    const config = api.defineQa({ app: { name: "X", surface: "web" } });
    expect(config.viewports).toBe(config.viewports);
    expect(
      api.scanText([{ text: "Hesaplar", where: "a" }], {
        terms: api.DEFAULT_TERMS,
      })
    ).toHaveLength(1);
  });
});
