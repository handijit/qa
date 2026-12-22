import inspectTours from "../probes/inspect-tours";
import type {
  TourBlocked,
  TourEntry,
  TourMotionState,
  TourState,
} from "../probes/inspect-tours";
import type { RunContext } from "../types/run-context";
import { dismissDialogs, openWith, settle } from "./screen.helper";

const CLICK = { timeout: 5000 };
/** A tour longer than this is taken as one that never ends. */
const MAX_STEPS = 60;
/**
 * A step's screen is on its way for up to three seconds (ui's `TOUR_TARGET_WAIT_MS`) while the
 * card before it still stands: the tour is read again until it has moved, or has said that the
 * step is missing.
 */
const MOVE_WAIT_MS = 4500;
const MOVE_POLL_MS = 100;
/** How often a target that cannot be pressed is read again before it is a finding. */
const STILL_READS = 10;

/** What tells a tour that has moved from one still standing. */
const placeOf = (state: TourState): string =>
  state === null ? "" : [state.step, ...state.missing].join(" ");

/** The tour once it is no longer at `from`; where it is when the wait is over. */
const readMoved = async (
  { page }: Pick<RunContext, "page">,
  from: TourState
): Promise<TourState> => {
  const until = Date.now() + MOVE_WAIT_MS;
  for (;;) {
    await settle(page);
    const state = (await page.evaluate(inspectTours, "state")) as TourState;
    if (placeOf(state) !== placeOf(from) || Date.now() >= until) return state;
    await new Promise((resolve) => setTimeout(resolve, MOVE_POLL_MS));
  }
};

/** Why the step's target cannot be pressed, once it stands still: the page scrolls to it first. */
const readBlocked = async (
  { page }: Pick<RunContext, "page">,
  from: NonNullable<TourState>
): Promise<TourBlocked | null> => {
  let { blocked } = from;
  for (let read = 0; blocked !== null && read < STILL_READS; read += 1) {
    await new Promise((resolve) => setTimeout(resolve, MOVE_POLL_MS));
    const state = (await page.evaluate(inspectTours, "state")) as TourState;
    blocked = state?.blocked ?? null;
  }
  return blocked;
};

/**
 * Runs every guided tour the help panel lists (3.4, TASARIM §11 "Rehber turları"): each from a
 * fresh start, forward to its end; a step whose target was missing or hidden, a tour that opens no
 * step, or one that does not end is a finding. 3.5: a step's animation that does not move, or two
 * kinds of animation drawn alike (ui 4.7.2 drew every pointer at the corner), is one too.
 */
const runTours = async (context: RunContext): Promise<void> => {
  const { page, config, log } = context;
  const spec = config.tours;
  const none = (message: string): void =>
    log.add({
      screen: "Rehber turları",
      check: "tour",
      rule: "tour.none",
      message,
    });
  if (spec === null) {
    // A program's window has its tours (TASARIM §11); a web page may have none.
    if (config.app.surface === "desktop")
      none("Rehber turu denenmedi: `tours: { open }` verilmemiş");
    return;
  }
  const open = async (): Promise<void> => {
    await config.app.reset?.(page);
    // The help panel (or a tour) still open covers the way to it.
    await dismissDialogs(page, config);
    await openWith(page, config, spec.open, context.baseUrl);
  };
  let tours: TourEntry[];
  try {
    await open();
    tours = (await page.evaluate(inspectTours, "list")) as TourEntry[];
  } catch (error) {
    log.add({
      screen: "Rehber turları",
      check: "tour",
      rule: "tour.unreachable",
      message: `Turların listesi açılamadı: ${(error as Error).message.split("\n")[0]}`,
    });
    return;
  }
  if (tours.length === 0) {
    none("Yardım hiç rehber turu vermiyor");
    return;
  }
  /** Each animation kind's drawing, first seen where. */
  const drawings = new Map<string, { variant: string; screen: string }>();
  const variants = new Set<string>();
  const checkMotion = (
    screen: string,
    motion: TourMotionState | null
  ): void => {
    if (motion === null) return;
    if (!motion.isMoving) {
      log.add({
        screen,
        check: "tour",
        rule: "tour.motion-still",
        message: "Adımın animasyonu oynamıyor",
        target: motion.variant,
      });
    }
    if (variants.has(motion.variant)) return;
    variants.add(motion.variant);
    const seen = drawings.get(motion.drawing);
    if (seen === undefined) {
      drawings.set(motion.drawing, { variant: motion.variant, screen });
      return;
    }
    log.add({
      screen,
      check: "tour",
      rule: "tour.motion-alike",
      message: `"${motion.variant}" animasyonu "${seen.variant}" ile aynı çiziliyor (${seen.screen})`,
      target: motion.variant,
    });
  };
  for (const tour of tours) {
    const screen = `Rehber turu › ${tour.title}`;
    const missing = new Set<string>();
    const blocked = new Map<string, TourBlocked>();
    let state: TourState;
    let steps = 0;
    try {
      await open();
      await page.locator(`[data-qa-tour="${tour.id}"]`).click(CLICK);
      state = await readMoved(context, null);
      if (state === null) {
        log.add({
          screen,
          check: "tour",
          rule: "tour.empty",
          message: "Tur hiçbir adım göstermeden kapandı",
          target: tour.id,
        });
        continue;
      }
      while (state !== null && steps < MAX_STEPS) {
        for (const id of state.missing) missing.add(id);
        checkMotion(screen, state.motion);
        const stands = await readBlocked(context, state);
        if (stands !== null) blocked.set(state.step, stands);
        steps += 1;
        await page.locator("[data-ui-tour] [data-tour-forward]").click(CLICK);
        const before: TourState = state;
        state = await readMoved(context, before);
        // The forward button leads nowhere: it would not on the next press either.
        if (placeOf(state) === placeOf(before)) break;
      }
    } catch (error) {
      log.add({
        screen,
        check: "tour",
        rule: "tour.failed",
        message: `Tur yürütülemedi: ${(error as Error).message.split("\n")[0]}`,
        target: tour.id,
      });
      continue;
    }
    if (state !== null) {
      log.add({
        screen,
        check: "tour",
        rule: "tour.endless",
        message: `Tur bitmedi: ${String(steps)}. adımda kaldı`,
        target: tour.id,
      });
    }
    for (const id of missing) {
      log.add({
        screen,
        check: "tour",
        rule: "tour.step-missing",
        message:
          "Turun adımının gösterdiği öğe ekranda yok ya da gizli; adım atlandı",
        target: id,
      });
    }
    for (const [id, why] of blocked) {
      log.add({
        screen,
        check: "tour",
        rule: "tour.target-blocked",
        message:
          why === "disabled"
            ? "Turun gösterdiği düğme pasif: kullanıcı adımı deneyemez"
            : "Turun gösterdiği öğenin üstünde başka bir öğe var; basılamaz",
        target: id,
      });
    }
  }
};

export { runTours };
