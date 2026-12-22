import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, sep } from "node:path";

// Every launch of a program in a test writes some fifteen megabytes in a folder of its own. None was
// ever removed: in a day of runs the computer's temporary folder grew to thirty gigabytes.

/** The folders this process made and has not removed. */
const made = new Set<string>();
let isWatched = false;

/** What Chromium keeps for itself: no evidence, and most of the size. */
const CACHES = new Set([
  "blob_storage",
  "Cache",
  "Code Cache",
  "Crashpad",
  "DawnGraphiteCache",
  "DawnWebGPUCache",
  "GPUCache",
  "Shared Dictionary",
]);
/** "qa-4711-Ab12Cd", "qa-base-4711-Ab12Cd": the process that made it is in its name. */
const NAMED = /^qa-(?:[a-z]+-)*(\d+)-[A-Za-z0-9]{6}$/u;

const remove = (folder: string): void => {
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // Still held by a program that is closing: the next run's sweep takes it.
  }
};

const isRunning = (pid: number): boolean => {
  try {
    // Signal 0 asks; it stops nothing.
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** Removes the folders of test processes that were killed before they could. */
const sweep = (): void => {
  for (const name of readdirSync(tmpdir())) {
    const pid = NAMED.exec(name)?.[1];
    if (pid !== undefined && !isRunning(Number(pid)))
      remove(join(tmpdir(), name));
  }
};

/** Removes now every folder this process made; `qaFolder` does it by itself when the process ends. */
const removeQaFolders = (): void => {
  for (const folder of made) remove(folder);
  made.clear();
};

/**
 * 3.19: a temporary folder for a program's data in a test. It is gone when the test process ends,
 * passed or failed; one whose process was killed is removed by the next run. `prefix` begins with
 * "qa-" and is lower-case words ("qa-base-").
 */
const qaFolder = (prefix = "qa-"): string => {
  if (!/^qa-(?:[a-z]+-)*$/u.test(prefix))
    throw new RangeError(
      `qaFolder: "${prefix}" must be "qa-" or "qa-<word>-", so that a later run knows it`
    );
  if (!isWatched) {
    isWatched = true;
    process.once("exit", removeQaFolders);
    sweep();
  }
  const folder = mkdtempSync(join(tmpdir(), `${prefix}${process.pid}-`));
  made.add(folder);
  return folder;
};

/**
 * Copies this process's folders under `to` (the failed test's output folder), without Chromium's
 * caches: the evidence of a failure outlives the folder. Answers where each one went.
 */
const keepQaFolders = (to: string): string[] =>
  Array.from(made, (folder) => {
    const kept = join(to, basename(folder));
    cpSync(folder, kept, {
      recursive: true,
      filter: (source) =>
        !source
          .slice(folder.length)
          .split(sep)
          .some((part) => CACHES.has(part) || part.startsWith("Singleton")),
    });
    return kept;
  });

export { keepQaFolders, qaFolder, removeQaFolders };
