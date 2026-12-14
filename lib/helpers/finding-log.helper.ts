import type { Finding, Place, Severity } from "../types";
import { SEVERITIES, severityOf } from "./severity.helper";

/** A finding before its severity is decided. */
type FindingInput = Omit<Finding, "severity" | "alsoIn">;

/** Collects findings; the same problem seen at another size or theme is one finding. */
type FindingLog = {
  /** Records a finding (or adds its place to the same one seen before). */
  add: (finding: FindingInput) => void;
  /** Every finding, most severe first, then in the order found. */
  list: () => Finding[];
};

const placeOf = ({ viewport, theme }: Place): string =>
  [viewport, theme].filter((part) => part !== undefined).join("/");

const createFindingLog = (
  overrides: Readonly<Record<string, Severity>>
): FindingLog => {
  const byKey = new Map<string, Finding>();
  const add = (input: FindingInput): void => {
    const key = [
      input.rule,
      input.screen,
      input.target ?? "",
      input.message,
    ].join("\u0000");
    const known = byKey.get(key);
    if (known === undefined) {
      byKey.set(key, { ...input, severity: severityOf(input.rule, overrides) });
      return;
    }
    const place = placeOf(input);
    if (place === "" || place === placeOf(known)) return;
    known.alsoIn = [...new Set([...(known.alsoIn ?? []), place])];
  };
  const list = (): Finding[] =>
    [...byKey.values()].sort(
      (a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)
    );
  return { add, list };
};

export type { FindingInput, FindingLog };
export { createFindingLog };
