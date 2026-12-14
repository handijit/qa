import { describe, expect, test } from "vitest";

import { createFindingLog } from "../lib/helpers/finding-log.helper";
import { isAtLeast, severityOf } from "../lib/helpers/severity.helper";

describe("severityOf", () => {
  test("should follow TASARIM section 12 by rule, then by family", () => {
    expect(severityOf("task.failed", {})).toBe("critical");
    expect(severityOf("task.over-budget", {})).toBe("high");
    expect(severityOf("text.raw-key", {})).toBe("high");
    expect(severityOf("format.money", {})).toBe("medium");
    expect(severityOf("overflow.page", {})).toBe("medium");
    expect(severityOf("overflow.offscreen-control", {})).toBe("high");
    expect(severityOf("diff.pixels", {})).toBe("low");
    expect(severityOf("unknown.rule", {})).toBe("high");
  });

  test("should take an override by rule before one by family", () => {
    expect(severityOf("format.money", { format: "low" })).toBe("low");
    expect(
      severityOf("format.money", { format: "low", "format.money": "critical" })
    ).toBe("critical");
  });

  test("should compare severities", () => {
    expect(isAtLeast("critical", "low")).toBe(true);
    expect(isAtLeast("low", "high")).toBe(false);
    expect(isAtLeast("high", "high")).toBe(true);
  });
});

describe("createFindingLog", () => {
  test("should merge the same finding seen at other sizes and themes, most severe first", () => {
    const log = createFindingLog({});
    const base = {
      screen: "A",
      check: "overflow" as const,
      rule: "overflow.page",
      message: "m",
    };
    log.add({ ...base, viewport: "1280x800", theme: "light" });
    log.add({ ...base, viewport: "1280x800", theme: "light" });
    log.add({ ...base, viewport: "390x844", theme: "dark" });
    log.add({ ...base, viewport: "390x844", theme: "dark" });
    log.add({ ...base });
    log.add({ screen: "A", check: "task", rule: "task.failed", message: "x" });
    log.add({
      screen: "A",
      check: "text",
      rule: "text.forbidden",
      message: "y",
      target: "t",
    });
    log.add({
      screen: "A",
      check: "text",
      rule: "text.forbidden",
      message: "y",
      target: "t",
    });
    const list = log.list();
    expect(list.map((finding) => finding.rule)).toEqual([
      "task.failed",
      "text.forbidden",
      "overflow.page",
    ]);
    expect(list[2]?.alsoIn).toEqual(["390x844/dark"]);
    expect(list[1]?.alsoIn).toBeUndefined();
  });
});
