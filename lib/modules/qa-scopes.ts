import { screensOf } from "../helpers/screens-of.helper";
import type { CheckGroup, RouteSpec, Theme, Viewport } from "../types";
import DEFAULT_VIEWPORTS from "./default-viewports";

/** The environment variable that asks for every screen in full: `QA_FULL=1`. */
const FULL = "QA_FULL";

type ScopesDefinition = {
  /** Every screen of the program, the engine's and its own. */
  screens: readonly RouteSpec[];
  /**
   * The names of the screens this program owns: the ones it adds, and the engine's it changes. A
   * name that no screen has throws. `[]` for a program that is its engine under another name.
   */
  own: readonly string[];
  /**
   * What the engine's own window tests in full, the list its package ships (`keepScreenList`). A
   * shared screen, tab or dialog that is not in it throws: nobody would test it in full.
   */
  engine?: readonly string[];
  /**
   * A shared screen the program calls otherwise, by the program's name: `{ Danışanlar: "Hastalar" }`
   * for a screen with its tabs and dialogs, `{ "Danışanlar › Yeni danışan": "Hastalar › Yeni hasta" }`
   * for one of them.
   */
  sameAs?: Readonly<Record<string, string>>;
  /** The import kinds the program adds to its engine's (`party.account`). Default none. */
  ownImports?: readonly string[];
  /**
   * Every screen and import in full: the nightly run, and the first program of an engine that has
   * no window of its own. Default: `QA_FULL=1` in the environment.
   */
  isFull?: boolean;
};

/** What `defineQa` and `runQa` take for one part of the program: `{ ...scope, app }`, `scope.checks`. */
type QaScope = {
  routes: RouteSpec[];
  checks: CheckGroup[];
  /** Absent: every size of the surface. */
  viewports?: Viewport[];
  /** Absent: both themes. */
  themes?: Theme[];
};

type QaScopes = {
  /** The engine's screens: opened and read once, at one size in the light theme. Null: none. */
  shared: QaScope | null;
  /** The program's own: every size and theme, every button, what is typed. Null: none. */
  own: QaScope | null;
  /** `imports.only`: the kinds to bring in; undefined for all of them, `[]` for none. */
  imports: string[] | undefined;
};

const quoted = (names: readonly string[]): string =>
  names.map((name) => `"${name}"`).join(", ");

/** The shared screens the engine's window does not test in full, by the program's names. */
const untestedOf = (
  shared: readonly RouteSpec[],
  engine: readonly string[],
  sameAs: Readonly<Record<string, string>>
): string[] => {
  const tested = new Set(engine);
  const names = screensOf(shared);
  const known = new Set(names.map(({ name }) => name));
  const wrong = Object.entries(sameAs).filter(
    ([name, theirs]) => !known.has(name) || !tested.has(theirs)
  );
  if (wrong.length > 0)
    throw new RangeError(
      `qaScopes: sameAs names a screen that is not there: ${wrong.map(([name, theirs]) => `"${name}" → "${theirs}"`).join(", ")}`
    );
  return names
    .filter(({ name, route }) => {
      const inside = name.slice(route.name.length);
      const theirs =
        sameAs[name] ?? `${sameAs[route.name] ?? route.name}${inside}`;
      return !tested.has(theirs);
    })
    .map(({ name }) => name);
};

/**
 * What a program's gate runs (3.23, AGENT_GUIDE §7 "Test düzeni"): a screen is tested in full once,
 * where it is owned. The engine's own window tests its screens in full; the program opens them once
 * and tests only its own in full. Every screen is in one of the two scopes, and a shared one that the
 * engine's window does not test throws.
 */
const qaScopes = ({
  screens,
  own,
  engine,
  sameAs = {},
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
      `qaScopes: no screen is named ${quoted(unknown)}; the screens are ${names.join(", ")}`
    );
  const isOwn = ({ name }: RouteSpec): boolean => isFull || own.includes(name);
  const owned = screens.filter(isOwn);
  const rest = screens.filter((screen) => !isOwn(screen));
  if (rest.length > 0) {
    if (engine === undefined)
      throw new RangeError(
        "qaScopes: `engine` must be the list of screens the engine's window tests in full; without one run with `isFull`"
      );
    const untested = untestedOf(rest, engine, sameAs);
    if (untested.length > 0)
      throw new RangeError(
        `qaScopes: the engine's window does not test ${quoted(untested)} in full: add them to its tour, or name their screens in \`own\``
      );
  }
  return {
    shared:
      rest.length === 0
        ? null
        : {
            routes: rest,
            checks: ["tour"],
            viewports: DEFAULT_VIEWPORTS.desktop.slice(0, 1),
            themes: ["light"],
          },
    own:
      owned.length === 0
        ? null
        : { routes: owned, checks: ["tour", "typing", "buttons"] },
    imports: isFull ? undefined : [...ownImports],
  };
};

export type { QaScope, QaScopes, ScopesDefinition };
export default qaScopes;
