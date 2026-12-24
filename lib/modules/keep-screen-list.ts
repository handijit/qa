import { existsSync, readFileSync, writeFileSync } from "node:fs";

import type { QaReport, Theme } from "../types";
import DEFAULT_VIEWPORTS from "./default-viewports";

/** The environment variable that writes the list instead of comparing it: `QA_UPDATE=1`. */
const UPDATE = "QA_UPDATE";
const THEMES: readonly Theme[] = ["light", "dark"];
/** Each size in each theme, as a shot names them. */
const LOOKS = DEFAULT_VIEWPORTS.desktop.flatMap(({ width, height }) =>
  THEMES.map((theme) => `${width}x${height}/${theme}`)
);

/** What each part of a full test is called in the refusal. */
const PARTS = {
  tour: "every size and theme",
  buttons: "every button",
  typing: "typing",
} as const;

/**
 * The list of screens an engine's window tests in full (3.23), kept in a file the package ships and
 * `qaScopes` reads as `engine`. It comes from the runs' own reports, not from what someone wrote: a
 * screen, tab or dialog is in it when passed runs saw it at every size in both themes, pressed its
 * buttons and typed in it. Call it last, with every report of the run. Throws when a screen misses a
 * part, or when the file says something else; `QA_UPDATE=1` writes the file.
 */
const keepScreenList = (reports: readonly QaReport[], file: string): void => {
  const passed = reports.filter(({ exitCode }) => exitCode === 0);
  const ranOn = (check: "buttons" | "typing"): Set<string> =>
    new Set(
      passed
        .filter(({ checks }) => checks.includes(check))
        .flatMap(({ declared }) => declared)
    );
  const looks = new Map<string, Set<string>>();
  for (const { checks, screens } of passed) {
    if (!checks.includes("tour")) continue;
    for (const { name, shots } of screens) {
      const seen = looks.get(name) ?? new Set<string>();
      for (const { viewport, theme } of shots) seen.add(`${viewport}/${theme}`);
      looks.set(name, seen);
    }
  }
  const covered = {
    tour: new Set(
      [...looks]
        .filter(([, seen]) => LOOKS.every((look) => seen.has(look)))
        .map(([name]) => name)
    ),
    buttons: ranOn("buttons"),
    typing: ranOn("typing"),
  };
  const all = [...new Set(reports.flatMap(({ declared }) => declared))].sort();
  const lacking = all.flatMap((name) => {
    const missing = (Object.keys(PARTS) as (keyof typeof PARTS)[])
      .filter((part) => !covered[part].has(name))
      .map((part) => PARTS[part]);
    return missing.length === 0 ? [] : [`"${name}" (${missing.join(", ")})`];
  });
  if (all.length === 0 || lacking.length > 0)
    throw new Error(
      `keepScreenList: not tested in full: ${lacking.join("; ") || "no screen at all"}`
    );
  if (process.env[UPDATE] === "1") {
    writeFileSync(file, `${JSON.stringify(all, null, 2)}\n`);
    return;
  }
  const kept = existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as string[])
    : [];
  const added = all.filter((name) => !kept.includes(name));
  const gone = kept.filter((name) => !all.includes(name));
  if (added.length + gone.length > 0)
    throw new Error(
      `keepScreenList: ${file} is out of date (new: ${added.join(", ") || "none"}; gone: ${gone.join(", ") || "none"}); run once more with ${UPDATE}=1`
    );
};

export default keepScreenList;
