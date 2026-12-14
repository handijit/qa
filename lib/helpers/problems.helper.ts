import type { Place } from "../types";
import type { RunContext } from "../types/run-context";

const LABELS = {
  "error.page": "Yakalanmamış hata",
  "error.console": "Konsol hatası",
  "error.crash": "Sayfa çöktü",
};

/** Records the page's errors since the last call at `place`, with `cause` when known. */
const recordProblems = (
  context: RunContext,
  place: Place,
  cause?: string
): void => {
  for (const { rule, text } of context.session.drain()) {
    context.log.add({
      ...place,
      check: "error",
      rule,
      message: `${LABELS[rule]}: ${text.split("\n")[0]}`,
      ...(cause === undefined ? {} : { target: cause }),
    });
  }
};

export { recordProblems };
