import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { runButtons } from "../helpers/buttons.helper";
import { renderContactSheet } from "../helpers/contact-sheet.helper";
import { createFindingLog } from "../helpers/finding-log.helper";
import { runImports } from "../helpers/imports.helper";
import { recordProblems } from "../helpers/problems.helper";
import { settleExpected } from "../helpers/expected.helper";
import { reopen, settle } from "../helpers/screen.helper";
import { sessionOf } from "../helpers/session.helper";
import { isAtLeast, SEVERITIES, TRIAL_RULES } from "../helpers/severity.helper";
import { runTasks } from "../helpers/tasks.helper";
import { runLists } from "../helpers/trial.helper";
import { declaredScreens, runEnter, runTour } from "../helpers/tour.helper";
import { runTours } from "../helpers/tours.helper";
import { runTyping } from "../helpers/typing.helper";
import type {
  CheckGroup,
  QaConfig,
  QaPage,
  QaReport,
  Severity,
  Theme,
  Viewport,
} from "../types";
import type { RunContext } from "../types/run-context";
import renderMarkdown from "./render-markdown";

/** Options of `runQa`. */
type RunOptions = {
  /**
   * The output folder: `shots/`, `diffs/`, `report.json`, `report.md`, `index.html`. The run
   * empties `shots/` and `diffs/` first, so they hold this run's images only.
   */
  out: string;
  /**
   * The phases to run, always in this order. Default all: tour, typing (what is typed as a dialog
   * opens is kept, 3.18), buttons, tasks, tours (the guided tours, 3.4), imports (every import from
   * a file, 3.15). `lists` (3.24: a list that is cut says so) is only run when named here.
   */
  checks?: CheckGroup[];
};

/**
 * Runs the acceptance gates of TASARIM.md section 12 on an open page (a browser page or an
 * Electron window): the screen tour with its layout, text, menu and primary rules, the
 * every-button sentinel on the toured screens, and the click-budget tasks. Writes the
 * screenshots, the JSON and Markdown report and the contact sheet to `out`, and returns the
 * report; its `exitCode` is 1 when a finding at or above `failOn` exists.
 */
const runQa = async (
  page: QaPage,
  config: QaConfig,
  {
    out,
    checks = ["tour", "typing", "buttons", "tasks", "tours", "imports"],
  }: RunOptions
): Promise<QaReport> => {
  const startedAt = new Date().toISOString();
  // A screen that is gone (renamed or removed) must not leave an earlier run's image behind.
  // A run that breaks off must not leave an earlier one's report either: `keepScreenList` reads them.
  await Promise.all(
    ["shots", "diffs", "report.json"].map((folder) =>
      rm(join(out, folder), { recursive: true, force: true })
    )
  );
  await mkdir(out, { recursive: true });
  const session = await sessionOf(page);
  const context: RunContext = {
    page,
    config,
    log: createFindingLog(config.severity),
    session,
    out,
    baseUrl: config.app.url ?? page.url(),
    screens: [],
    enterScreens: [],
    imports: [],
  };
  // The first size and theme before anything is read: a window that starts narrower (a CI
  // runner's screen) would show the shell's collapsed menu, where no menu item is visible.
  await config.app.setViewport(page, config.viewports[0] as Viewport);
  await config.app.setTheme(page, config.themes[0] as Theme);
  await settle(page);
  recordProblems(context, { screen: "Açılış" });

  const hasButtons = checks.includes("buttons");
  const toured =
    checks.includes("tour") || hasButtons
      ? await runTour(context, checks.includes("tour"))
      : [];
  if (checks.includes("lists"))
    await runLists(context, declaredScreens(context), (screen) =>
      reopen(page, config, screen, context.baseUrl)
    );
  // Typing writes nothing and needs the records its dialogs open on: an Enter, a press or a task
  // may use up the sample's only one. An import leaves records behind, so it comes after everything else.
  if (checks.includes("typing"))
    await runTyping(context, declaredScreens(context));
  await runEnter(context);
  if (hasButtons) await runButtons(context, toured);
  const tasks = checks.includes("tasks") ? await runTasks(context) : [];
  if (checks.includes("tours")) await runTours(context);
  if (checks.includes("imports")) await runImports(context);

  const all = settleExpected(
    context.log,
    config.routes,
    checks.includes("tour")
  );
  const findings = all.filter(({ rule }) => !TRIAL_RULES.has(rule));
  const summary = Object.fromEntries(
    SEVERITIES.map((severity) => [
      severity,
      findings.filter((finding) => finding.severity === severity).length,
    ])
  ) as Record<Severity, number>;
  const report: QaReport = {
    product: config.app.name,
    startedAt,
    finishedAt: new Date().toISOString(),
    summary: { ...summary, total: findings.length },
    checks: [...checks],
    declared: declaredScreens(context).map(({ name }) => name),
    imports: context.imports,
    ...(config.engine === undefined ? {} : { engine: config.engine }),
    testedHere: config.testedHere,
    screens: context.screens,
    tasks,
    findings,
    trial: all.filter(({ rule }) => TRIAL_RULES.has(rule)),
    failOn: config.failOn,
    exitCode: findings.some((finding) =>
      isAtLeast(finding.severity, config.failOn)
    )
      ? 1
      : 0,
  };
  await writeFile(
    join(out, "report.json"),
    `${JSON.stringify(report, null, 2)}\n`
  );
  await writeFile(join(out, "report.md"), renderMarkdown(report));
  await writeFile(join(out, "index.html"), renderContactSheet(report));
  return report;
};

export type { RunOptions };
export default runQa;
