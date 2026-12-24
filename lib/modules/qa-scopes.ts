import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { screensOf } from "../helpers/screens-of.helper";
import type { CheckGroup, RouteSpec, Theme, Viewport } from "../types";
import type { ScreenList } from "../types/engine-ref";
import DEFAULT_VIEWPORTS from "./default-viewports";
import engineOf from "./engine-of";

/** The environment variable that asks for every screen in full: `QA_FULL=1`. */
const FULL = "QA_FULL";
/** The list's name in the engine's package. */
const LIST = "qa-screens.json";

type ScopesDefinition = {
  /** Every screen of the program, the engine's and its own. */
  screens: readonly RouteSpec[];
  /**
   * The names of the screens this program owns: the ones it adds, and the engine's it changes. A
   * name that no screen has throws. `[]` for a program that is its engine under another name.
   */
  own: readonly string[];
  /** The installed engine's folder: `node_modules/@handijitcom/engine-…`. */
  engine: string;
  /**
   * What was tested in full with this engine, as `keepScreenList` wrote it. Default: the
   * `qa-screens.json` the engine ships. An engine without a window of its own: the list its first
   * program wrote. No such file, or one of another version: everything runs in full.
   */
  list?: string;
  /** The import kinds the program adds or changes: brought in whatever the list says. */
  ownImports?: readonly string[];
  /** Every screen and import in full. Default: `QA_FULL=1` in the environment (the nightly run). */
  isFull?: boolean;
};

/** What `defineQa` and `runQa` take for one part of the run: `{ ...scope, app }`, `scope.checks`. */
type QaScope = {
  routes: RouteSpec[];
  checks: CheckGroup[];
  /** Absent: every size of the surface. */
  viewports?: Viewport[];
  /** Absent: both themes. */
  themes?: Theme[];
  /** For the report: the engine's screens this phase runs here, as the engine's list lacks them. */
  testedHere: string[];
};

/** Each is null when it has no screen. */
type QaScopes = {
  /** The screens the engine's window toured in full: opened once, at one size in the light theme. */
  brief: QaScope | null;
  /** The rest, at every size in both themes. */
  tour: QaScope | null;
  /** The program's own, and what the engine's window did not type in. */
  typing: QaScope | null;
  /** The program's own, and what the engine's window did not press. */
  buttons: QaScope | null;
  /** To spread into `imports`: the kinds the engine's window brought in are left out. */
  imports: { except: string[] };
};

const NOTHING: Omit<ScreenList, "engine"> = {
  tour: [],
  typing: [],
  buttons: [],
  imports: [],
};

/** The list, if it speaks of the very engine that is installed. */
const readList = (engine: string, path: string): typeof NOTHING => {
  if (!existsSync(path)) return NOTHING;
  const list = JSON.parse(readFileSync(path, "utf8")) as ScreenList;
  const { name, version } = engineOf(engine);
  return list.engine.name === name && list.engine.version === version
    ? list
    : NOTHING;
};

/**
 * What a program's gate runs (3.23, AGENT_GUIDE §7 "Test düzeni"): a screen is tested in full once,
 * where it is owned. For each phase apart, what the engine's window already tested is only opened
 * here; whatever its list lacks (a screen, one of its tabs or dialogs) is tested here in full, with
 * the program's own. So nothing goes untested, and an engine whose window is not complete holds
 * nobody up.
 */
const qaScopes = ({
  screens,
  own,
  engine,
  list = join(engine, LIST),
  ownImports = [],
  isFull = process.env[FULL] === "1",
}: ScopesDefinition): QaScopes => {
  if (screens.length === 0)
    throw new RangeError("qaScopes: `screens` must list the program's screens");
  const names = screens.map(({ name }) => name);
  const twice = names.find((name, index) => names.indexOf(name) !== index);
  if (twice !== undefined)
    throw new RangeError(`qaScopes: two screens are named "${twice}"`);
  // A screen renamed in the engine must not leave the program's full run without a word.
  const unknown = own.filter((name) => !names.includes(name));
  if (unknown.length > 0)
    throw new RangeError(
      `qaScopes: no screen is named ${unknown.map((name) => `"${name}"`).join(", ")}; the screens are ${names.join(", ")}`
    );
  const tested = isFull ? NOTHING : readList(engine, list);
  const lacking = (
    check: "buttons" | "tour" | "typing",
    route: RouteSpec
  ): string[] =>
    screensOf([route])
      .map(({ name }) => name)
      .filter((name) => !tested[check].includes(name));
  const full = (check: "buttons" | "tour" | "typing"): QaScope | null => {
    const routes = screens.filter(
      (route) => own.includes(route.name) || lacking(check, route).length > 0
    );
    if (routes.length === 0) return null;
    return {
      routes,
      checks: [check],
      testedHere: isFull
        ? []
        : routes
            .filter(({ name }) => !own.includes(name))
            .flatMap((route) => lacking(check, route)),
    };
  };
  const tour = full("tour");
  const rest = screens.filter((route) => tour?.routes.includes(route) !== true);
  return {
    brief:
      rest.length === 0
        ? null
        : {
            routes: rest,
            checks: ["tour"],
            viewports: DEFAULT_VIEWPORTS.desktop.slice(0, 1),
            themes: ["light"],
            testedHere: [],
          },
    tour,
    typing: full("typing"),
    buttons: full("buttons"),
    imports: {
      except: tested.imports.filter((kind) => !ownImports.includes(kind)),
    },
  };
};

export type { QaScope, QaScopes, ScopesDefinition };
export default qaScopes;
