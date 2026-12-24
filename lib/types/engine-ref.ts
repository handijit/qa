/** An engine package and the version a run was made against. */
type EngineRef = { name: string; version: string };

/** What an engine's window tested in full, phase by phase: only what passed is in it. */
type ScreenList = {
  engine: EngineRef;
  /** The program definition the window was built with, a mark for each part but the words. */
  program: Record<string, string>;
  /** Screens, tabs and dialogs seen at every size in both themes. */
  tour: string[];
  /** Those typed in. */
  typing: string[];
  /** Those whose every button was pressed. */
  buttons: string[];
  /** The import kinds brought in and taken back. */
  imports: string[];
};

export type { EngineRef, ScreenList };
