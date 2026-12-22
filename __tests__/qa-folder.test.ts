import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import type * as Fs from "node:fs";
import { tmpdir } from "node:os";
import type * as Os from "node:os";
import { basename, dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type * as QaFolder from "../lib/modules/qa-folder";

// The computer's temporary folder is a folder of the test's own: a sweep reads all of it.
let root = "";
let failsOn = "";
vi.mock("node:os", async (original) => ({
  ...(await original<typeof Os>()),
  tmpdir: () => root,
}));
vi.mock("node:fs", async (original) => {
  const fs = await original<typeof Fs>();
  return {
    ...fs,
    rmSync: (path: string, options: object) => {
      if (failsOn !== "" && path.includes(failsOn)) throw new Error("EBUSY");
      fs.rmSync(path, options);
    },
  };
});

let folders: typeof QaFolder;
const real = process.env.TMPDIR ?? "/tmp";

beforeEach(async () => {
  root = real;
  root = mkdtempSync(join(real, `qa-test-${process.pid}-`));
  failsOn = "";
  vi.resetModules();
  folders = await import("../lib/modules/qa-folder");
});
afterEach(() => {
  failsOn = "";
  folders.removeQaFolders();
  process.removeListener("exit", folders.removeQaFolders);
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("qaFolder", () => {
  test("should make a folder that names its process and goes when the process ends", () => {
    const once = vi.spyOn(process, "once");
    const [first, second] = [folders.qaFolder(), folders.qaFolder("qa-base-")];
    expect(dirname(first)).toBe(tmpdir());
    expect(basename(first)).toMatch(new RegExp(`^qa-${process.pid}-`));
    expect(basename(second)).toMatch(new RegExp(`^qa-base-${process.pid}-`));
    expect(once).toHaveBeenCalledExactlyOnceWith(
      "exit",
      folders.removeQaFolders
    );
    writeFileSync(join(first, "veri.db"), "x");
    folders.removeQaFolders();
    expect([first, second].map((folder) => existsSync(folder))).toEqual([
      false,
      false,
    ]);
  });

  test("should remove what a killed process left, and nothing else", () => {
    const kept = [
      // Alive: this process, and one that belongs to somebody else.
      `qa-${process.pid}-Ab12Cd`,
      "qa-777-Ab12Cd",
      // No name of ours.
      "qa-Ab12Cd",
      "rapor-999-Ab12Cd",
    ];
    for (const name of [...kept, "qa-999-Ab12Cd", "qa-base-999-Ab12Cd"])
      mkdirSync(join(root, name));
    vi.spyOn(process, "kill").mockImplementation((pid) => {
      if (pid === 777) throw Object.assign(new Error("x"), { code: "EPERM" });
      if (pid === 999) throw Object.assign(new Error("x"), { code: "ESRCH" });
      return true;
    });
    const mine = folders.qaFolder();
    expect(readdirSync(root).sort()).toEqual([...kept, basename(mine)].sort());
  });

  test("should leave a folder still held to the next run", () => {
    const folder = folders.qaFolder();
    failsOn = basename(folder);
    expect(() => folders.removeQaFolders()).not.toThrow();
    expect(existsSync(folder)).toBe(true);
  });

  test("should refuse a name a later run would not know", () => {
    expect(() => folders.qaFolder("deneme-")).toThrow(RangeError);
    expect(() => folders.qaFolder("qa-Deneme-")).toThrow(/qa-<word>-/u);
  });
});

describe("keepQaFolders", () => {
  test("should copy the evidence without Chromium's caches", () => {
    const folder = folders.qaFolder();
    for (const name of ["Cache", "veri"]) mkdirSync(join(folder, name));
    writeFileSync(join(folder, "Cache", "data_0"), "x");
    writeFileSync(join(folder, "SingletonLock"), "x");
    writeFileSync(join(folder, "veri", "program.db"), "x");
    const [kept] = folders.keepQaFolders(join(root, "sonuc"));
    expect(kept).toBe(join(root, "sonuc", basename(folder)));
    folders.removeQaFolders();
    expect(readdirSync(kept as string)).toEqual(["veri"]);
    expect(readdirSync(join(kept as string, "veri"))).toEqual(["program.db"]);
  });
});
