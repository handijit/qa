import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import inspectFields from "../probes/inspect-fields";
import type { FieldsInspection } from "../probes/inspect-fields";
import type { Place, Theme } from "../types";
import type { RunContext } from "../types/run-context";

/**
 * 3.9 (TASARIM §9): a date field in a language other than Turkish ("mm/dd/yyyy"), and a quantity
 * of four digits or more written without its thousands dot ("48250"), on one screen at one size
 * and theme.
 */
const checkFields = async (
  context: RunContext,
  place: Place & { viewport: string; theme: Theme }
): Promise<void> => {
  const found = (await context.page.evaluate(
    inspectFields,
    undefined
  )) as FieldsInspection;
  if (found.dateFields > 0 && !/^tr\b/iu.test(found.language)) {
    context.log.add({
      ...place,
      check: "format",
      rule: "format.date-locale",
      message: `Tarih alanı Türkçe değil (${found.language}): "gg.aa.yyyy" yerine yabancı biçim görünüyor`,
      target: found.language,
    });
  }
  for (const field of found.ungrouped) {
    context.log.add({
      screen: place.screen,
      check: "format",
      rule: "format.ungrouped-number",
      message: `"${field.text}" binlik noktasız: miktar "${Number(field.text).toLocaleString("tr-TR")}" yazılır (kod değilse)`,
      target: field.label === "" ? field.text : field.label,
    });
  }
};

/**
 * 3.9: the environment of a program launched for the gates: Turkish and Istanbul's time, the same
 * in every theme and on every computer, without `ELECTRON_RUN_AS_NODE`. Pass it as
 * `_electron.launch({ env: qaLaunchEnv(), args: [...QA_LAUNCH_ARGS, ...] })`.
 */
const qaLaunchEnv = (
  base: Readonly<Record<string, string | undefined>> = process.env,
  extra: Readonly<Record<string, string>> = {}
): Record<string, string> => {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(base))
    if (value !== undefined && name !== "ELECTRON_RUN_AS_NODE")
      env[name] = value;
  return {
    ...env,
    TZ: "Europe/Istanbul",
    LANG: "tr_TR.UTF-8",
    LC_ALL: "tr_TR.UTF-8",
    ...extra,
  };
};

/**
 * 3.9: Chromium's language for a launched program (electron 1.13 sets it too). 3.20.3: and the quiet
 * start, which leaves the focus, the keyboard and the mouse to whoever works on the computer. The
 * arguments stand before the program's folder, where Electron reads its own.
 */
const QA_LAUNCH_ARGS: readonly string[] = [
  "--lang=tr-TR",
  "-r",
  // No `new URL`: under jsdom it is the page's, which node refuses, and an engine's screen test
  // imports this entry for `undeclaredCells`.
  join(dirname(fileURLToPath(import.meta.url)), "quiet.cjs"),
];

export { checkFields, QA_LAUNCH_ARGS, qaLaunchEnv };
