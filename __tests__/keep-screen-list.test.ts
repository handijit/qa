import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, test } from "vitest";

import {
  DEFAULT_VIEWPORTS,
  engineOf,
  keepScreenList,
  qaFolder,
  removeQaFolders,
} from "../lib";
import type { QaReport } from "../lib";

const SCREENS = ["Müşteri", "Müşteri › Sil"];
const ENGINE = { name: "@handijitcom/engine-x", version: "1.0.4" };
const PROGRAM = { id: "host", menu: ["today"] };
const MARKS = { menu: expect.stringMatching(/^[0-9a-f]{16}$/) as string };
const shots = (sizes = 3, themes = ["light", "dark"]) =>
  DEFAULT_VIEWPORTS.desktop.slice(0, sizes).flatMap(({ width, height }) =>
    themes.map((theme) => ({
      viewport: `${String(width)}x${String(height)}`,
      theme,
      file: "",
    }))
  );

let reports = "";
let file = "";
const write = (
  folder: string,
  report: Partial<Omit<QaReport, "engine" | "screens">> & {
    engine?: object;
    shots?: ReturnType<typeof shots>;
  }
): void => {
  mkdirSync(join(reports, folder), { recursive: true });
  writeFileSync(
    join(reports, folder, "report.json"),
    JSON.stringify({
      engine: ENGINE,
      declared: SCREENS,
      imports: [],
      exitCode: 0,
      screens: SCREENS.map((name) => ({ name, shots: report.shots ?? [] })),
      ...report,
    })
  );
};
const keep = () =>
  keepScreenList({ reports, engine: ENGINE, program: PROGRAM, file });

beforeEach(() => {
  reports = qaFolder();
  file = join(qaFolder(), "qa-screens.json");
});
afterAll(removeQaFolders);

describe("keepScreenList", () => {
  test("should write what each phase tested, from every folder with a report", () => {
    write("tour", { checks: ["tour"], shots: shots() });
    write("typing", { checks: ["typing"], declared: ["Müşteri"] });
    write("buttons", { checks: ["buttons"] });
    write("imports", {
      checks: ["imports"],
      declared: [],
      imports: ["b", "a"],
    });
    mkdirSync(join(reports, "broken-off"));
    const list = keep();
    expect(list).toEqual({
      engine: ENGINE,
      program: MARKS,
      tour: SCREENS,
      typing: ["Müşteri"],
      buttons: SCREENS,
      imports: ["a", "b"],
    });
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(list);
  });

  test("should put the sizes and themes of several tours together", () => {
    write("light", { checks: ["tour"], shots: shots(3, ["light"]) });
    expect(keep().tour).toEqual([]);
    write("dark", { checks: ["tour"], shots: shots(3, ["dark"]) });
    expect(keep().tour).toEqual(SCREENS);
  });

  test("should not take a screen seen at one size, or only opened to press its buttons", () => {
    write("brief", { checks: ["tour"], shots: shots(1) });
    write("buttons", { checks: ["buttons"], shots: shots() });
    expect(keep().tour).toEqual([]);
  });

  test.each<[string, object]>([
    ["a red run", { exitCode: 1 }],
    ["another version", { engine: { ...ENGINE, version: "1.0.3" } }],
    ["another engine", { engine: { ...ENGINE, name: "engine-y" } }],
    ["a run that does not say what it tested", { engine: undefined }],
  ])("should take nothing from %s", (_, report) => {
    write("all", {
      checks: ["tour", "typing", "buttons"],
      shots: shots(),
      imports: ["a"],
      ...report,
    });
    expect(keep()).toEqual({
      engine: ENGINE,
      program: MARKS,
      tour: [],
      typing: [],
      buttons: [],
      imports: [],
    });
  });
});

test("engineOf should read the name and version only", () => {
  expect(engineOf(join(import.meta.dirname, ".."))).toEqual({
    name: "@handijitcom/qa",
    version: expect.stringMatching(/^\d+\.\d+\.\d+$/) as string,
  });
});
