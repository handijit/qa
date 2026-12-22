import inspectTyping from "../probes/inspect-typing";
import type { TypingField, TypingKind } from "../probes/inspect-typing";
import type { RunContext } from "../types/run-context";
import { recordProblems } from "./problems.helper";
import { dismissDialogs, openWith, settle } from "./screen.helper";
import type { ScreenRef } from "./screen.helper";

/** How long a drawing the page scheduled waits, as behind a busy computer's other work. */
const HOLD_MS = 150;
/** How long a dialog, or a list's search field, may take to be there. */
const FIELD_MS = 1500;
/** The most fields of one dialog: a table of lines repeats its own. */
const MOST = 40;

type Answer = { keys: string[]; value: string };
const digits = (text: string): string => text.replace(/\D/gu, "");
/** What is typed in a field of each kind, and what then stands in it. Digits fit every field. */
const ANSWERS: Record<Exclude<TypingKind, "none">, Answer> = {
  text: { keys: ["ControlOrMeta+a", "2", "3"], value: "23" },
  list: { keys: ["2", "3"], value: "23" },
  date: { keys: [..."15102026"], value: "2026-10-15" },
  time: { keys: [..."0915"], value: "09:15" },
  datetime: {
    keys: [..."15102026", "Tab", ..."0915"],
    value: "2026-10-15T09:15",
  },
};

type Typed = TypingField & { typed: string; stands: string };

/** Opens the dialog and types in its field `index`: at once with the drawings held, or calmly. */
const typeIn = async (
  { page, config, baseUrl }: RunContext,
  screen: ScreenRef,
  index: number,
  isCalm: boolean
): Promise<Typed> => {
  await config.app.reset?.(page);
  await dismissDialogs(page, config);
  await openWith(page, config, screen.route.open, baseUrl);
  if (!isCalm)
    await page.evaluate(inspectTyping, { action: "hold", holdMs: HOLD_MS });
  try {
    await screen.dialog?.open(page);
    if (isCalm) await settle(page);
    const field = (await page.evaluate(inspectTyping, {
      action: "focus",
      index,
      waitMs: FIELD_MS,
      except: config.rules.discardDialog,
    })) as TypingField;
    if (field.kind === "none") return { ...field, typed: "", stands: "" };
    if (isCalm) await settle(page);
    const { keys, value } = ANSWERS[field.kind];
    for (const key of keys) await page.keyboard.press(key);
    await page.evaluate(
      (ms) => new Promise((done) => setTimeout(done, ms)),
      HOLD_MS * 2
    );
    const stands = (await page.evaluate(inspectTyping, {
      action: "read",
    })) as string | null;
    return { ...field, typed: value, stands: stands ?? "" };
  } finally {
    if (!isCalm) await page.evaluate(inspectTyping, { action: "release" });
    await settle(page);
  }
};

/**
 * 3.18: what is typed the moment a dialog opens is kept, its first letter too. Every field of every
 * dialog is, in turn, the first one typed in, while the drawings of the dialog's own data are held
 * back. A field that changes what is typed by a rule of its own does so in a calm dialog as well: it
 * is asked again there before anything is called lost.
 */
const runTyping = async (
  context: RunContext,
  screens: readonly ScreenRef[]
): Promise<void> => {
  const { page, config, log } = context;
  for (const screen of screens) {
    if (screen.dialog === undefined) continue;
    const place = { screen: screen.name };
    try {
      let count = 1;
      for (let index = 0; index < Math.min(count, MOST); index += 1) {
        const first = await typeIn(context, screen, index, false);
        count = Math.max(count, first.count);
        if (digits(first.stands) === digits(first.typed)) continue;
        const calm = await typeIn(context, screen, index, true);
        if (digits(calm.stands) === digits(first.stands)) continue;
        log.add({
          ...place,
          check: "form",
          rule: "form.lost-typing",
          message: `"${first.label}" alanına pencere açılır açılmaz "${first.typed}" yazıldı, alanda "${first.stands}" kaldı: yazılan, sonradan gelen bir çizimle ezilmez`,
          target: first.label,
        });
      }
    } catch (error) {
      log.add({
        ...place,
        check: "form",
        rule: "form.typing-failed",
        message: `Pencereye yazma denenemedi: ${(error as Error).message.split("\n")[0]}`,
      });
    }
    recordProblems(context, place, "pencere açılır açılmaz yazınca");
  }
  await dismissDialogs(page, config).catch(() => undefined);
};

export { runTyping };
