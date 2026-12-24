import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { definitionMarks } from "../helpers/program-changes.helper";
import type { ProgramDefinition } from "../helpers/program-changes.helper";
import type { QaReport, Theme } from "../types";
import type { EngineRef, ScreenList } from "../types/engine-ref";
import DEFAULT_VIEWPORTS from "./default-viewports";

const THEMES: readonly Theme[] = ["light", "dark"];
/** Each size in each theme, as a shot names them. */
const LOOKS = DEFAULT_VIEWPORTS.desktop.flatMap(({ width, height }) =>
  THEMES.map((theme) => `${String(width)}x${String(height)}/${theme}`)
);

type KeepOptions = {
  /** The folder the runs' own folders are in (`host/qa-report`). */
  reports: string;
  /** The engine tested, `engineOf(…)`. A report of another engine or version is not read. */
  engine: EngineRef;
  /** The definition the window was built with, from the engine's `define…Program`. */
  program: ProgramDefinition;
  /** The file to write: `qa-screens.json` beside the engine's package.json, and in its `files`. */
  file: string;
};

const sorted = (names: Iterable<string>): string[] =>
  [...new Set(names)].sort();

/**
 * Writes the list of what an engine's window tested in full (3.23), which `qaScopes` reads in the
 * engine's programs. It comes from the runs' reports: only from a passed one, of this very version.
 * What is not in it the programs test in full themselves, so a red or missing run is no error here.
 * Call it after the last run of the window's tests; a single test run again is enough to complete it.
 */
const keepScreenList = ({
  reports,
  engine,
  program,
  file,
}: KeepOptions): ScreenList => {
  const passed = readdirSync(reports)
    .map((folder) => join(reports, folder, "report.json"))
    .filter((path) => existsSync(path))
    .map((path) => JSON.parse(readFileSync(path, "utf8")) as QaReport)
    .filter(
      (report) =>
        report.exitCode === 0 &&
        report.engine?.name === engine.name &&
        report.engine.version === engine.version
    );
  const declaredIn = (check: "buttons" | "typing"): string[] =>
    sorted(
      passed
        .filter(({ checks }) => checks.includes(check))
        .flatMap(({ declared }) => declared)
    );
  const looks = new Map<string, Set<string>>();
  for (const { checks, screens } of passed) {
    // A run of the buttons opens its screens too, but judges nothing it sees there.
    if (!checks.includes("tour")) continue;
    for (const { name, shots } of screens) {
      const seen = looks.get(name) ?? new Set<string>();
      for (const { viewport, theme } of shots) seen.add(`${viewport}/${theme}`);
      looks.set(name, seen);
    }
  }
  const list: ScreenList = {
    engine,
    program: definitionMarks(program),
    tour: sorted(
      [...looks]
        .filter(([, seen]) => LOOKS.every((look) => seen.has(look)))
        .map(([name]) => name)
    ),
    typing: declaredIn("typing"),
    buttons: declaredIn("buttons"),
    imports: sorted(passed.flatMap(({ imports }) => imports)),
  };
  writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
  return list;
};

export type { KeepOptions };
export default keepScreenList;
