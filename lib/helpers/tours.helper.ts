import inspectTours from "../probes/inspect-tours";
import type { TourEntry, TourState } from "../probes/inspect-tours";
import type { RunContext } from "../types/run-context";
import { dismissDialogs, openWith, settle } from "./screen.helper";

const CLICK = { timeout: 5000 };
/** A tour longer than this is taken as one that never ends. */
const MAX_STEPS = 60;

/**
 * Runs every guided tour the help panel lists (3.4, TASARIM §11 "Rehber turları"): each from a
 * fresh start, forward to its end; a step whose target was missing or hidden, a tour that opens no
 * step, or one that does not end is a finding.
 */
const runTours = async (context: RunContext): Promise<void> => {
  const { page, config, log } = context;
  const spec = config.tours;
  if (spec === null) return;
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
  for (const tour of tours) {
    const screen = `Rehber turu › ${tour.title}`;
    const missing = new Set<string>();
    let state: TourState;
    let steps = 0;
    try {
      await open();
      await page.locator(`[data-qa-tour="${tour.id}"]`).click(CLICK);
      await settle(page);
      state = (await page.evaluate(inspectTours, "state")) as TourState;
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
        steps += 1;
        await page.locator("[data-ui-tour] [data-tour-forward]").click(CLICK);
        await settle(page);
        state = (await page.evaluate(inspectTours, "state")) as TourState;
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
        message: `Tur ${MAX_STEPS} adımda bitmedi`,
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
  }
};

export { runTours };
