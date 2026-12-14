// Runs inside the page under test, on every document (an init script); self-contained.

/** Window with the binding the runner exposes. */
type CountingWindow = Window & {
  __hdQaInput?: (kind: "click" | "key", amount: number) => unknown;
  __hdQaCounting?: boolean;
};

/**
 * Reports every user click and keystroke to the runner's `__hdQaInput` binding. Text put in a
 * field without key presses (Playwright's `fill`) counts one keystroke per character changed;
 * a choice made in a `<select>` without a click counts one click.
 */
const countInput = (
  // Only the user's own input counts, not a click the page's script makes. A parameter so a
  // test can stand in for the browser, which alone can make a trusted event.
  isUserEvent: (event: Event) => boolean = (event) => event.isTrusted
): void => {
  const host = window as CountingWindow;
  if (host.__hdQaCounting === true) return;
  host.__hdQaCounting = true;
  const report = (kind: "click" | "key", amount: number): void => {
    void host.__hdQaInput?.(kind, amount);
  };
  const lengths = new WeakMap<EventTarget, number>();
  let lastKeyAt = 0;
  let lastClickAt = 0;
  const lengthOf = (target: EventTarget | null): number =>
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
      ? target.value.length
      : 0;
  document.addEventListener(
    "focusin",
    (event) => {
      // A dispatched event always has a target.
      const target = event.target as EventTarget;
      lengths.set(target, lengthOf(target));
    },
    true
  );
  document.addEventListener(
    "click",
    (event) => {
      if (!isUserEvent(event)) return;
      lastClickAt = Date.now();
      report("click", 1);
    },
    true
  );
  document.addEventListener(
    "keydown",
    (event) => {
      if (
        !isUserEvent(event) ||
        ["Shift", "Control", "Alt", "Meta"].includes(event.key)
      )
        return;
      lastKeyAt = Date.now();
      report("key", 1);
    },
    true
  );
  document.addEventListener(
    "input",
    (event) => {
      const target = event.target as EventTarget;
      const before = lengths.get(target) ?? 0;
      const after = lengthOf(target);
      lengths.set(target, after);
      if (Date.now() - lastKeyAt > 50)
        report("key", Math.max(1, Math.abs(after - before)));
    },
    true
  );
  document.addEventListener(
    "change",
    (event) => {
      if (
        event.target instanceof HTMLSelectElement &&
        Date.now() - lastClickAt > 50
      ) {
        report("click", 1);
      }
    },
    true
  );
};

export default countInput;
