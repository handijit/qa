import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { EngineRef } from "../types/engine-ref";

/**
 * The engine in `folder` with its version (3.23): `engineOf("node_modules/@handijitcom/engine-…")` in a
 * program, `engineOf(".")` in the engine itself. Given to `defineQa` as `engine`, it says in the report
 * what was tested.
 */
const engineOf = (folder: string): EngineRef => {
  const { name, version } = JSON.parse(
    readFileSync(join(folder, "package.json"), "utf8")
  ) as EngineRef;
  return { name, version };
};

export default engineOf;
