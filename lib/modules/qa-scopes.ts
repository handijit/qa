import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  definitionChanges,
  sourceChanges,
} from "../helpers/program-changes.helper";
import type { ProgramDefinition } from "../helpers/program-changes.helper";
import { screensOf } from "../helpers/screens-of.helper";
import type { CheckGroup, Look, RouteSpec } from "../types";
import type { ScreenList } from "../types/engine-ref";
import engineOf from "./engine-of";

/** The environment variable that asks for every screen in full: `QA_FULL=1`. */
const FULL = "QA_FULL";
/** The list's name in the engine's package. */
const LIST = "qa-screens.json";
/** How an engine's screen is seen again in a program: the narrow end in light, the wide in dark. */
const ENDS: readonly Look[] = [
  { viewport: { width: 1280, height: 800 }, theme: "light" },
  { viewport: { width: 1920, height: 1080 }, theme: "dark" },
];

type ScopesDefinition = {
  /** Every screen of the program. */
  screens: readonly RouteSpec[];
  /** The program's definition, as its engine's `define…Program` returned it. */
  program: ProgramDefinition;
  /** The installed engine's folder: `node_modules/@handijitcom/engine-…`. */
  engine: string;
  /**
   * What was tested in full with this engine, as `keepScreenList` wrote it. Default: the
   * `qa-screens.json` the engine ships. An engine without a window of its own: the list its first
   * program wrote. No such file, or one of another version: everything runs in full.
   */
  list?: string;
  /** The program's folder, read for what changes the engine's screens. Default the current one. */
  root?: string;
  /** Every screen and import in full. Default: `QA_FULL=1` in the environment (the nightly run). */
  isFull?: boolean;
};

/** What `defineQa` and `runQa` take for one part of the run: `{ ...scope, app }`, `scope.checks`. */
type QaScope = {
  routes: RouteSpec[];
  checks: CheckGroup[];
  /** Absent: every size in both themes. */
  looks?: Look[];
  /** For the report: what of the engine this phase tests here in full, or why it tests everything. */
  testedHere: string[];
};

/** Each is null when it has no screen. */
type QaScopes = {
  /** The screens the engine's window toured in full: seen at 1280 in light and at 1920 in dark. */
  brief: QaScope | null;
  /** The rest, at every size in both themes. */
  tour: QaScope | null;
  /** What the engine's window did not type in. */
  typing: QaScope | null;
  /** What the engine's window did not press. */
  buttons: QaScope | null;
  /** To spread into `imports`: the kinds the engine's window brought in are left out. */
  imports: { except: string[] };
};

type Tested = Pick<ScreenList, "buttons" | "imports" | "tour" | "typing">;
const NOTHING: Tested = { tour: [], typing: [], buttons: [], imports: [] };

/** What the engine's window tested for this program; nothing, and why, when it does not hold here. */
const readTested = (
  engine: string,
  path: string,
  { program, root }: { program: ProgramDefinition; root: string }
): { tested: Tested; why?: string } => {
  const nothing = (why: string) => ({
    tested: NOTHING,
    why: `Bütün ekranlar: ${why}`,
  });
  if (!existsSync(path)) return nothing("motorun ekran listesi yok");
  const list = JSON.parse(readFileSync(path, "utf8")) as ScreenList;
  const { name, version } = engineOf(engine);
  if (list.engine.name !== name || list.engine.version !== version)
    return nothing(
      `liste ${list.engine.name} ${list.engine.version} için, kurulu motor ${name} ${version}`
    );
  const changes = [
    ...definitionChanges(program, list.program),
    ...sourceChanges(root),
  ];
  return changes.length === 0
    ? { tested: list }
    : nothing(
        `program motorun ekranlarını değiştiriyor (${changes.join("; ")})`
      );
};

/**
 * What a program's gate runs (3.23, AGENT_GUIDE §7 "Test düzeni"). A program that hands its engine
 * nothing but its name and words only looks at what the engine's window tested in
 * full, and tests the rest itself, phase by phase. One that changes or extends the engine in any
 * other way tests everything in full: its sources do not say which screens it touches. Nothing here
 * is left to someone's memory, so nothing goes untested.
 */
const qaScopes = ({
  screens,
  program,
  engine,
  list = join(engine, LIST),
  root = ".",
  isFull = process.env[FULL] === "1",
}: ScopesDefinition): QaScopes => {
  if (screens.length === 0)
    throw new RangeError("qaScopes: `screens` must list the program's screens");
  const names = screens.map(({ name }) => name);
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice !== undefined)
    throw new RangeError(`qaScopes: two screens are named "${twice}"`);
  const { tested, why } = isFull
    ? { tested: NOTHING, why: "Bütün ekranlar: istendi" }
    : readTested(engine, list, { program, root });
  const lacking = (
    check: "buttons" | "tour" | "typing",
    route: RouteSpec
  ): string[] =>
    screensOf([route])
      .map(({ name }) => name)
      .filter((name) => !tested[check].includes(name));
  const full = (check: "buttons" | "tour" | "typing"): QaScope | null => {
    const routes = screens.filter((route) => lacking(check, route).length > 0);
    if (routes.length === 0) return null;
    return {
      routes,
      checks: [check],
      testedHere:
        why === undefined
          ? routes.flatMap((route) => lacking(check, route))
          : [why],
    };
  };
  const tour = full("tour");
  const rest = screens.filter((route) => tour?.routes.includes(route) !== true);
  return {
    brief:
      rest.length === 0
        ? null
        : { routes: rest, checks: ["tour"], looks: [...ENDS], testedHere: [] },
    tour,
    typing: full("typing"),
    buttons: full("buttons"),
    imports: { except: tested.imports },
  };
};

export type { QaScope, QaScopes, ScopesDefinition };
export default qaScopes;
