// The state one run shares between its phases. Internal; type-only.
import type { FindingLog } from "../helpers/finding-log.helper";
import type { ScreenRef } from "../helpers/screen.helper";
import type { PageSession } from "../helpers/session.helper";
import type { QaConfig, QaPage, ScreenRecord } from "./index";

type RunContext = {
  page: QaPage;
  config: QaConfig;
  log: FindingLog;
  session: PageSession;
  /** The output folder. */
  out: string;
  /** What relative routes resolve against. */
  baseUrl: string;
  /** The toured screens, in order. */
  screens: ScreenRecord[];
  /** The toured dialogs with a one-line field, for the Enter check. */
  enterScreens: ScreenRef[];
  /** The import kinds tried. */
  imports: string[];
};

export type { RunContext };
