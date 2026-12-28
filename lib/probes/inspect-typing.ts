// Runs inside the page under test; self-contained (see inspect-page.ts): every name it uses is
// declared in its body.
//
// What a person types is never drawn over. A program that reads a list as its dialog opens has the
// answer waiting to be drawn while the first key comes; if anything makes React draw between the
// browser's change and React's own listener, the field's old value goes back over the key. On a fast
// computer that happens now and then. "hold" makes it happen every time: React schedules its
// drawings through a MessageChannel, whose messages are held back.

type TypingKind = "text" | "date" | "time" | "datetime" | "list" | "none";

type TypingField = {
  /** The fields and searched lists of the open dialog. */
  count: number;
  kind: TypingKind;
  label: string;
};

type TypingProbe =
  | { action: "hold"; holdMs: number }
  | { action: "release" }
  /** Waits for the dialog's field `index` and puts the focus in it, in one step. */
  | { action: "focus"; index: number; waitMs: number; except: string }
  /** The value of the field focused last. */
  | { action: "read" };

type Post = typeof MessagePort.prototype.postMessage;
type Holder = Window & { __hdQaPost?: Post };

const inspectTyping = async (
  probe: TypingProbe
): Promise<TypingField | string | null> => {
  const MARK = "data-qa-typing";
  const FIELDS =
    "input:not([type=checkbox], [type=radio], [type=file], [type=color], [type=range], [type=hidden], [type=button], [type=submit], [type=month], [type=week], [role=combobox]), textarea";
  // A list that opens a search field of its own, and one whose box is typed in itself (ui 4.32).
  const LISTS = "button[role=combobox], button[aria-haspopup=listbox]";
  const TYPED_LISTS = "input[role=combobox]";
  const holder = window as Holder;
  const wait = (ms: number): Promise<void> =>
    new Promise((done) => setTimeout(done, ms));
  const isShown = (element: Element): boolean => {
    if (element.getClientRects().length === 0) return false;
    if (element.closest("details:not([open]) > :not(summary)") !== null)
      return false;
    return getComputedStyle(element).visibility !== "hidden";
  };

  if (probe.action === "hold") {
    const post = (holder.__hdQaPost ??= MessagePort.prototype.postMessage);
    const { holdMs } = probe;
    MessagePort.prototype.postMessage = function (
      this: MessagePort,
      ...message: unknown[]
    ) {
      setTimeout(() => {
        post.apply(this, message as Parameters<Post>);
      }, holdMs);
    } as Post;
    return null;
  }
  if (probe.action === "release") {
    if (holder.__hdQaPost !== undefined)
      MessagePort.prototype.postMessage = holder.__hdQaPost;
    delete holder.__hdQaPost;
    return null;
  }
  if (probe.action === "read") {
    const field = document.querySelector<HTMLInputElement>(`[${MARK}]`);
    return field === null ? null : field.value;
  }

  const { index, waitMs, except } = probe;
  const fieldsNow = (): HTMLElement[] => {
    const dialog = Array.from(
      document.querySelectorAll('dialog[open], [role="dialog"]')
    )
      .filter((element) => isShown(element) && !element.matches(except))
      .at(-1);
    return Array.from(
      dialog?.querySelectorAll<HTMLElement>(
        `${FIELDS}, ${LISTS}, ${TYPED_LISTS}`
      ) ?? []
    ).filter(
      (element) =>
        isShown(element) &&
        !element.matches(":disabled, [readonly], [aria-readonly=true]")
    );
  };
  let fields = fieldsNow();
  for (
    const until = Date.now() + waitMs;
    fields.length <= index && Date.now() < until;
    fields = fieldsNow()
  )
    await wait(10);
  const field = fields[index];
  if (field === undefined)
    return { count: fields.length, kind: "none", label: "" };

  const labelled = field.getAttribute("aria-labelledby");
  const label = (
    field.getAttribute("aria-label") ??
    (labelled === null
      ? (field as HTMLInputElement).labels?.[0]?.textContent
      : labelled
          .split(/\s+/u)
          .map((id) => document.getElementById(id)?.textContent ?? "")
          .join(" ")) ??
    ""
  )
    .replace(/\s+/gu, " ")
    .trim();
  for (const marked of document.querySelectorAll(`[${MARK}]`))
    marked.removeAttribute(MARK);

  if (field.matches(LISTS)) {
    field.click();
    const isSearched = (): boolean =>
      document.activeElement instanceof HTMLInputElement &&
      !fields.includes(document.activeElement);
    for (
      const until = Date.now() + waitMs;
      !isSearched() && Date.now() < until;
    )
      await wait(10);
    // A list with nothing to type in is chosen from, not searched.
    if (!isSearched()) return { count: fields.length, kind: "none", label };
    (document.activeElement as Element).setAttribute(MARK, "");
    return { count: fields.length, kind: "list", label };
  }
  field.setAttribute(MARK, "");
  field.focus();
  if (field.matches(TYPED_LISTS))
    return { count: fields.length, kind: "list", label };
  const type = field.getAttribute("type");
  return {
    count: fields.length,
    kind:
      type === "date" || type === "time"
        ? type
        : type === "datetime-local"
          ? "datetime"
          : "text",
    label,
  };
};

export type { TypingField, TypingKind, TypingProbe };
export default inspectTyping;
