// The public entry. No logic here; this list is the package's public contract.
import assertQaPassed from "./modules/assert-qa-passed";
import DEFAULT_ALLOW from "./modules/default-allow";
import DEFAULT_FORMATS from "./modules/default-formats";
import DEFAULT_TERMS from "./modules/default-terms";
import DEFAULT_VIEWPORTS from "./modules/default-viewports";
import defineQa from "./modules/define-qa";
import electronHooks from "./modules/electron-hooks";
import type {
  ElectronHooks,
  ElectronMain,
  QaElectronApp,
} from "./modules/electron-hooks";
import engineOf from "./modules/engine-of";
import hasButtonRun from "./modules/has-button-run";
import leaveTo from "./modules/leave-to";
import keepScreenList from "./modules/keep-screen-list";
import type { KeepOptions } from "./modules/keep-screen-list";
import qaScopes from "./modules/qa-scopes";
import type { QaScope, QaScopes, ScopesDefinition } from "./modules/qa-scopes";
import rawPhones from "./modules/raw-phones";
import renderMarkdown from "./modules/render-markdown";
import type { ProgramDefinition } from "./helpers/program-changes.helper";
import runQa from "./modules/run-qa";
import type { RunOptions } from "./modules/run-qa";
import scanText from "./modules/scan-text";
import type { TextIssue, TextScanOptions, TextUnit } from "./modules/scan-text";
import type {
  AppSpec,
  ButtonSpec,
  CheckGroup,
  CheckId,
  CutList,
  DialogSpec,
  DiffSpec,
  DiscoverSpec,
  Finding,
  FormatRule,
  ImportFieldSpec,
  ImportKindSpec,
  ImportsSpec,
  Look,
  Place,
  QaConfig,
  QaConsoleMessage,
  QaDefinition,
  QaDialog,
  QaLocator,
  QaPage,
  QaReport,
  RouteSpec,
  RuleSpec,
  ScreenMatch,
  ScreenOpener,
  ScreenRecord,
  Severity,
  Shot,
  TaskRecord,
  TaskSpec,
  TermRule,
  Theme,
  ThemeSetter,
  Viewport,
  ViewportSetter,
} from "./types";

import type { EngineRef, ScreenList } from "./types/engine-ref";
import undeclaredCells from "./probes/undeclared-cells";
import unsaidCells from "./probes/unsaid-cells";
import { SETTINGS_NAMES } from "./helpers/nav.helper";
import { QA_LAUNCH_ARGS, qaLaunchEnv } from "./helpers/fields.helper";
import { keepQaFolders, qaFolder, removeQaFolders } from "./modules/qa-folder";

export {
  assertQaPassed,
  DEFAULT_ALLOW,
  DEFAULT_FORMATS,
  DEFAULT_TERMS,
  DEFAULT_VIEWPORTS,
  defineQa,
  electronHooks,
  engineOf,
  hasButtonRun,
  keepQaFolders,
  keepScreenList,
  leaveTo,
  QA_LAUNCH_ARGS,
  qaFolder,
  qaLaunchEnv,
  qaScopes,
  rawPhones,
  removeQaFolders,
  renderMarkdown,
  runQa,
  scanText,
  SETTINGS_NAMES,
  undeclaredCells,
  unsaidCells,
};
export type {
  AppSpec,
  ButtonSpec,
  CheckGroup,
  CheckId,
  CutList,
  DialogSpec,
  DiffSpec,
  DiscoverSpec,
  ElectronHooks,
  ElectronMain,
  EngineRef,
  Finding,
  FormatRule,
  ImportFieldSpec,
  ImportKindSpec,
  ImportsSpec,
  KeepOptions,
  Look,
  Place,
  ProgramDefinition,
  QaConfig,
  QaConsoleMessage,
  QaDefinition,
  QaDialog,
  QaElectronApp,
  QaLocator,
  QaPage,
  QaReport,
  QaScope,
  QaScopes,
  RouteSpec,
  RuleSpec,
  RunOptions,
  ScopesDefinition,
  ScreenList,
  ScreenMatch,
  ScreenOpener,
  ScreenRecord,
  Severity,
  Shot,
  TaskRecord,
  TaskSpec,
  TermRule,
  TextIssue,
  TextScanOptions,
  TextUnit,
  Theme,
  ThemeSetter,
  Viewport,
  ViewportSetter,
};
