// Loaded by Electron before the program under test (`-r`, in QA_LAUNCH_ARGS), never by the
// package's entry: `electron` is the program's, the package does not depend on it.
import { createRequire } from "node:module";

import { keepQuiet } from "./keep-quiet";
import type { QuietElectron } from "./keep-quiet";

keepQuiet(createRequire(import.meta.url)("electron") as QuietElectron);
