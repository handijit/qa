/** The read-only program's run: its buttons are greyed, so pressing them proves nothing. */
const READ_ONLY =
  /--handijit-license=revoked|launchReadOnlyProgram\(|^[^,]*read-only/u;

/** Whether a test presses the buttons: a list of checks with them, or `runQa` with no list at all. */
const isPressing = (body: string): boolean =>
  /\[[^\]]*['"]buttons['"][^\]]*\]/u.test(body) ||
  body
    .split(/\brunQa\(/u)
    .slice(1)
    .some((call) => !/\bchecks\b/u.test(call.slice(0, call.indexOf(");"))));

/**
 * Whether a program's QA file (its source text) has a run that presses every button of the writable
 * program (3.24). One that only tours its screens passes with a button that does nothing.
 * @example
 * expect(hasButtonRun(readFileSync("tests/e2e/qa.e2e.ts", "utf8"))).toBe(true);
 */
const hasButtonRun = (source: string): boolean =>
  source
    .split(/(?<!\.)\btest\(/u)
    .slice(1)
    .some((body) => !READ_ONLY.test(body) && isPressing(body));

export default hasButtonRun;
