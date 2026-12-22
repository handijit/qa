// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.
import type { ImportKindSpec } from "../types";

/**
 * The kinds a program's import offers, asked as its page asks (3.15): engine-kit's
 * `transfer.import.kinds` over `@handijitcom/electron`'s bridge; null when there is no answer.
 */
const readImportKinds = async (
  channel: string
): Promise<ImportKindSpec[] | null> => {
  const { desktop } = globalThis as {
    desktop?: {
      invoke?: Record<string, (input: unknown) => Promise<unknown>>;
    };
  };
  const answer = await desktop?.invoke?.["program:invoke"]?.({
    channel,
    input: {},
  });
  const kinds = Array.isArray(answer)
    ? answer
    : (answer as { value?: unknown } | null | undefined)?.value;
  return Array.isArray(kinds) ? (kinds as ImportKindSpec[]) : null;
};

export default readImportKinds;
