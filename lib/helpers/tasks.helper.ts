import type { TaskRecord, TaskSpec } from "../types";
import type { RunContext } from "../types/run-context";
import { recordProblems } from "./problems.helper";
import { checkLeftDialogs } from "./tabs.helper";
import {
  dismissDialogs,
  inspect,
  openWith,
  reopen,
  screenMismatch,
  settle,
} from "./screen.helper";

const matchesUrl = (url: string, pattern: string | RegExp): boolean =>
  typeof pattern === "string" ? url.includes(pattern) : pattern.test(url);

/** Brings the task's start screen up. */
const start = async (context: RunContext, task: TaskSpec): Promise<void> => {
  const { page, config, baseUrl } = context;
  const route =
    typeof task.start === "string"
      ? config.routes.find(({ name }) => name === task.start)
      : undefined;
  if (route !== undefined) {
    await reopen(page, config, { name: route.name, route }, baseUrl);
    return;
  }
  await config.app.reset?.(page);
  await dismissDialogs(page, config);
  if (task.start !== undefined)
    await openWith(page, config, task.start, baseUrl);
};

/** Runs one task and measures it against its budget, end screen and path. */
const runTask = async (
  context: RunContext,
  task: TaskSpec
): Promise<TaskRecord> => {
  const { page, config, log, session } = context;
  const screen = `Görev: ${task.name}`;
  const before = log.list().length;
  const record: TaskRecord = {
    name: task.name,
    clicks: 0,
    keys: 0,
    budget: task.budget,
    passed: false,
  };
  try {
    await start(context, task);
  } catch (error) {
    log.add({
      screen,
      check: "task",
      rule: "task.failed",
      message: `Görevin başlangıç ekranı açılamadı: ${(error as Error).message.split("\n")[0]}`,
    });
    return record;
  }
  session.drain();
  session.input.clicks = 0;
  session.input.keys = 0;
  session.urls.length = 0;
  try {
    await task.run(page);
    await settle(page);
  } catch (error) {
    log.add({
      screen,
      check: "task",
      rule: "task.failed",
      message: `Görev tamamlanamadı: ${(error as Error).message.split("\n")[0]}`,
    });
  }
  record.clicks = session.input.clicks;
  record.keys = session.input.keys;
  if (record.clicks > task.budget.clicks) {
    log.add({
      screen,
      check: "task",
      rule: "task.over-budget",
      message: `${record.clicks} tıklama (bütçe ${task.budget.clicks})`,
    });
  }
  if (task.budget.keys !== undefined && record.keys > task.budget.keys) {
    log.add({
      screen,
      check: "task",
      rule: "task.over-budget",
      message: `${record.keys} tuş (bütçe ${task.budget.keys})`,
    });
  }
  if (task.within !== undefined) {
    const within = task.within;
    const strays = [...new Set(session.urls)].filter(
      (url) => !within.some((pattern) => matchesUrl(url, pattern))
    );
    if (strays.length > 0) {
      log.add({
        screen,
        check: "task",
        rule: "task.left-path",
        message: "Görev kullanıcıyı başka bir ekrana götürdü",
        target: strays.join(", "),
      });
    }
  }
  if (task.end !== undefined) {
    const misses = screenMismatch(await inspect(page, config), task.end);
    if (misses.length > 0) {
      log.add({
        screen,
        check: "task",
        rule: "task.wrong-screen",
        message: "Görev beklenen ekranda bitmedi",
        target: misses.join("; "),
      });
    }
  }
  await checkLeftDialogs(context, screen);
  recordProblems(context, { screen });
  record.passed = log.list().length === before;
  return record;
};

/** The click-budget tasks (TASARIM.md section 12, görev testi). */
const runTasks = async (context: RunContext): Promise<TaskRecord[]> => {
  const records: TaskRecord[] = [];
  for (const task of context.config.tasks)
    records.push(await runTask(context, task));
  return records;
};

export { runTasks };
