import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

/** A real program that only names its engine; `.txt` keeps its files out of this package's checks. */
const THIN = join(import.meta.dirname, "thin-program");

export const thinFile = (path: string): string =>
  readFileSync(join(THIN, `${path}.txt`), "utf8");

/** Writes it to `folder`, some of its files otherwise. */
export const writeProgram = (
  folder: string,
  changed: Readonly<Record<string, string>> = {}
): string => {
  cpSync(THIN, folder, { recursive: true });
  for (const file of readdirSync(folder, { recursive: true }) as string[])
    if (file.endsWith(".txt"))
      renameSync(join(folder, file), join(folder, file.slice(0, -4)));
  for (const [path, text] of Object.entries(changed)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  return folder;
};
