import type { ElectronApplication, Page } from "@playwright/test";
import { describe, expect, expectTypeOf, test } from "vitest";

import { defineQa, electronHooks, runQa, scanText } from "../lib/index";
import type {
  Finding,
  QaConfig,
  QaElectronApp,
  QaPage,
  QaReport,
  Severity,
  TextIssue,
} from "../lib/index";

describe("type surface", () => {
  test("should take a real Playwright page and Electron application", () => {
    expectTypeOf<Page>().toExtend<QaPage>();
    expectTypeOf<ElectronApplication>().toExtend<QaElectronApp>();
    expectTypeOf(runQa).parameter(0).toEqualTypeOf<QaPage>();
    expectTypeOf(runQa).returns.resolves.toEqualTypeOf<QaReport>();
  });

  test("should return a filled config and typed findings", () => {
    const config = defineQa({ app: { name: "X", surface: "desktop" } });
    expectTypeOf(config).toEqualTypeOf<QaConfig>();
    expectTypeOf(config.app.setTheme).toBeFunction();
    expectTypeOf<Finding["severity"]>().toEqualTypeOf<Severity>();
    expectTypeOf(scanText([])).toEqualTypeOf<TextIssue[]>();
    expectTypeOf(electronHooks).returns.toHaveProperty("setViewport");
  });

  test("should refuse a definition without its app or with a wrong surface", () => {
    // @ts-expect-error the app is required
    expect(() => defineQa({})).toThrow(TypeError);
    // @ts-expect-error a surface is "desktop" or "web"
    expect(() => defineQa({ app: { name: "X", surface: "mobile" } })).toThrow(
      TypeError
    );
  });
});
