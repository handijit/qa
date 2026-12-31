import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import scanText from "../modules/scan-text";
import type { PageInspection } from "../probes/inspect-page";
import type {
  CheckId,
  Place,
  ScreenRecord,
  Shot,
  Theme,
  Viewport,
} from "../types";
import type { RunContext } from "../types/run-context";
import { decodePng, diffImages, encodePng } from "./png.helper";
import {
  checkBackHistory,
  checkEnter,
  checkScreenNav,
  hasEnterField,
} from "./nav.helper";
import { checkFields } from "./fields.helper";
import { checkOrder, checkPrint, checkWidths } from "./order.helper";
import type { Widths } from "./order.helper";
import { recordProblems } from "./problems.helper";
import { inspect, reopen, settle } from "./screen.helper";
import type { ScreenRef } from "./screen.helper";
import { checkLook, checkNarrowMenu } from "./trial.helper";
import { screensOf } from "./screens-of.helper";
import { slugify } from "./slug.helper";
import { checkLeftDialogs, checkTabs } from "./tabs.helper";
import type { SearchPlaces } from "./tabs.helper";

/** The shell's findings (menu, bottom bar) belong to no single screen. */
const SHELL = "Kabuk";
const MOBILE_WIDTH = 640;

const LAYOUT_MESSAGES: Record<string, string> = {
  "layout.document-scroll":
    "Pencere kayıyor: kabuk pencereye sığmıyor, bir öğe bölmesinden taşıyor",
  "overflow.page": "Sayfa yatay kayıyor",
  "overflow.clipped-text": "Metin üç noktasız kesiliyor",
  "overflow.ellipsis-no-tooltip": "Kesik metnin tam hali ipucunda yok",
  "error.load": "Sayfanın bilgileri okunamadı",
  "overflow.offscreen-control": "Denetim görünüm dışında ya da kesik",
};

const sizeOf = ({ width, height }: Viewport): string => `${width}x${height}`;

/** The rules that read one inspection: layout, menu, bottom bar, primary, texts. */
const checkInspection = (
  context: RunContext,
  screen: string,
  inspection: PageInspection,
  viewport: Viewport,
  theme: Theme
): void => {
  const { config, log } = context;
  const place: Place = { screen, viewport: sizeOf(viewport), theme };
  for (const issue of inspection.layout) {
    log.add({
      ...place,
      check: issue.rule.split(".")[0] as CheckId,
      rule: issue.rule,
      message: LAYOUT_MESSAGES[issue.rule] as string,
      target: issue.target,
      detail: issue.detail,
    });
  }

  // No menu limit (TASARIM §2): a desktop sidebar's items scroll inside it, so the
  // number of items is not a finding; the layout rules catch a window that scrolls instead.
  const bar = inspection.bottomBar.filter(
    ({ label }) => !/^daha fazla$/iu.test(label)
  );
  if (
    viewport.width <= MOBILE_WIDTH &&
    bar.length > config.rules.bottomBarMax
  ) {
    log.add({
      screen: SHELL,
      viewport: place.viewport,
      check: "menu",
      rule: "menu.bottom-bar",
      message: `Alt çubukta ${bar.length} madde (en çok ${config.rules.bottomBarMax} + Daha fazla)`,
      target: bar.map(({ label }) => label).join(", "),
    });
  }

  if (inspection.primaries.length > 1) {
    log.add({
      ...place,
      check: "primary",
      rule: "primary.count",
      message: `Görünümde ${inspection.primaries.length} birincil düğme (en çok 1)`,
      target: inspection.primaries.join(" | "),
    });
  }

  // The shell's texts (menu, header) are the same on every screen: reported once, as the shell's.
  for (const inShell of [false, true]) {
    const units = inspection.texts.filter((unit) => unit.inShell === inShell);
    for (const issue of scanText(units, {
      terms: config.terms,
      allow: config.allow,
      formats: config.formats,
    })) {
      log.add({ screen: inShell ? SHELL : screen, ...issue });
    }
  }
  checkBalance(context, place, inspection);
};

// TASARIM §9 "Bakiye borç mu?": a customer's or a party's balance reads
// "X TL borçlu", "X TL alacaklı" or "—", never a bare "Bakiye" or a signed amount. A statement's
// running column says so in every row, and its collections are written with their sign. What is left
// of the money that came and went ("Net", proved by its own row) is nobody's debt.
const BALANCE_LABEL = /^bakiye\s*:?$/iu;
const NEGATIVE_MONEY = /^[-−]\s*\d[\d.]*(?:,\d+)?\s*(?:TL|₺)$/u;

/** "Bakiye" as a label or column, and a negative amount, outside the exempt screens (Kasa). */
const checkBalance = (
  context: RunContext,
  place: Place,
  inspection: PageInspection
): void => {
  const exempt = context.config.rules.balanceExempt.some((pattern) =>
    typeof pattern === "string"
      ? place.screen === pattern || place.screen.startsWith(`${pattern} › `)
      : pattern.test(place.screen)
  );
  if (exempt) return;
  for (const unit of inspection.texts.filter(
    ({ inShell, isStatement }) => !inShell && isStatement !== true
  )) {
    const text = unit.text.trim();
    if (BALANCE_LABEL.test(text)) {
      context.log.add({
        ...place,
        check: "text",
        rule: "text.balance-label",
        message:
          '"Bakiye" ne dediğini söylemiyor: tutar "X TL borçlu", "X TL alacaklı" ya da "—" yazılır (sütun "Kalan borç")',
        target: unit.where,
      });
    } else if (unit.isNet !== true && NEGATIVE_MONEY.test(text)) {
      context.log.add({
        ...place,
        check: "format",
        rule: "format.negative-money",
        message: `Eksi tutar "${text}": "X TL borçlu" ya da "X TL alacaklı" yazılır`,
        target: unit.where,
      });
    }
  }
};

/** Compares a screenshot with its baseline; writes the diff image when they differ. */
const compareShot = async (
  context: RunContext,
  shot: Shot,
  screen: string
): Promise<void> => {
  const { diff } = context.config;
  if (diff === null) return;
  const baseline = join(diff.baseline, shot.file.replace(/^shots\//, ""));
  if (!existsSync(baseline)) return;
  const result = diffImages(
    decodePng(await readFile(baseline)),
    decodePng(await readFile(join(context.out, shot.file))),
    diff.tolerance
  );
  if (result.ratio <= diff.maxRatio) return;
  const place = { screen, viewport: shot.viewport, theme: shot.theme };
  if (result.image === null) {
    context.log.add({
      ...place,
      check: "diff",
      rule: "diff.size",
      message: "Ekran görüntüsünün boyu temel görüntüden farklı",
      target: shot.file,
    });
    return;
  }
  shot.diff = shot.file.replace(/^shots\//, "diffs/");
  await mkdir(join(context.out, "diffs"), { recursive: true });
  await writeFile(join(context.out, shot.diff), encodePng(result.image));
  context.log.add({
    ...place,
    check: "diff",
    rule: "diff.pixels",
    message: `Temel görüntüden %${(result.ratio * 100).toFixed(2)} piksel farklı`,
    target: shot.file,
    detail: `${result.differing} piksel`,
  });
};

/**
 * Tours one screen: every size × theme gets a screenshot and the inspection rules; the size and
 * theme are put back to the first ones afterwards. Returns the first inspection (for links).
 */
const tourScreen = async (
  context: RunContext,
  screen: ScreenRef,
  files: Set<string>,
  shoot: boolean,
  widths: Widths,
  places: SearchPlaces
): Promise<PageInspection | null> => {
  const { page, config } = context;
  try {
    await reopen(page, config, screen, context.baseUrl);
  } catch (error) {
    context.log.add({
      screen: screen.name,
      check: "tour",
      rule: "tour.unreachable",
      message: `Ekran açılamadı: ${(error as Error).message.split("\n")[0]}`,
    });
    recordProblems(context, { screen: screen.name });
    return null;
  }

  if (!shoot) return inspect(page, config);

  let base = slugify(screen.name);
  for (let n = 2; files.has(base); n += 1)
    base = `${slugify(screen.name)}-${n}`;
  files.add(base);

  const record: ScreenRecord = { name: screen.name, shots: [] };
  let first: PageInspection | null = null;
  await mkdir(join(context.out, "shots"), { recursive: true });
  for (const { viewport, theme } of config.looks) {
    await config.app.setViewport(page, viewport);
    await config.app.setTheme(page, theme);
    // 3.9.5: the pointer off the page before the shot. A control left under it (the last
    // click, or the computer's own cursor resting over the program's window) was photographed
    // and measured in its hover state, so one screen gave other pictures and other findings
    // from run to run (a switch's hover fill read as a frame nearer the card's edge).
    await page.mouse.move(-1, -1);
    await settle(page);
    const shot: Shot = {
      viewport: sizeOf(viewport),
      theme,
      file: `shots/${base}__${sizeOf(viewport)}__${theme}.png`,
    };
    await page.screenshot({
      path: join(context.out, shot.file),
      // A web page is photographed whole; a program window as the user sees it.
      fullPage: config.app.surface === "web",
      scale: "css",
    });
    const inspection = await inspect(page, config);
    first ??= inspection;
    checkInspection(context, screen.name, inspection, viewport, theme);
    await checkOrder(
      context,
      { screen: screen.name, viewport: sizeOf(viewport), theme },
      widths
    );
    await checkFields(context, {
      screen: screen.name,
      viewport: sizeOf(viewport),
      theme,
    });
    await checkLook(context, {
      screen: screen.name,
      viewport: sizeOf(viewport),
      theme,
    });
    await compareShot(context, shot, screen.name);
    record.shots.push(shot);
  }
  await config.app.setViewport(page, config.viewports[0] as Viewport);
  await config.app.setTheme(page, config.themes[0] as Theme);
  await settle(page);
  await checkScreenNav(context, screen.name);
  if (await hasEnterField(context, screen)) context.enterScreens.push(screen);
  await checkPrint(context, screen.name);
  await checkTabs(context, screen, places);
  recordProblems(context, { screen: screen.name });
  context.screens.push(record);
  return first;
};

/** The declared screens with their tabs and dialogs. */
const declaredScreens = (context: RunContext): ScreenRef[] =>
  screensOf(context.config.routes);

/**
 * The tour: the declared screens (or, without any, the main menu's items), then the same-origin
 * links found on them that no toured screen had as its address. Without `shoot` the screens are
 * only opened and read (for the sentinel), not photographed or checked. Returns the screens.
 */
const runTour = async (
  context: RunContext,
  shoot: boolean
): Promise<ScreenRef[]> => {
  const { page, config } = context;
  let screens = declaredScreens(context);
  if (config.discover.menu) {
    const declared = new Set(config.routes.map(({ name }) => name));
    const menu = (await inspect(page, config)).menu
      .map(({ label }) => label)
      .filter((label) => label !== "" && !declared.has(label));
    screens = [
      ...screens,
      ...[...new Set(menu)].map((label) => ({
        name: label,
        route: { name: label, open: { menu: label } },
      })),
    ];
  }
  if (screens.length === 0) {
    const here = page.url();
    screens = [{ name: "Başlangıç", route: { name: "Başlangıç", open: here } }];
  }

  const toured: ScreenRef[] = [];
  const visited = new Set<string>();
  const found: string[] = [];
  const files = new Set<string>();
  const widths: Widths = new Map();
  const places: SearchPlaces = { first: null };
  let discovered = 0;
  for (let index = 0; index < screens.length; index += 1) {
    const screen = screens[index] as ScreenRef;
    const inspection = await tourScreen(
      context,
      screen,
      files,
      shoot,
      widths,
      places
    );
    if (inspection !== null) {
      toured.push(screen);
      visited.add(inspection.url);
      if (config.discover.links) found.push(...inspection.links);
    }
    // The queue is at its end: the links found so far become screens of their own.
    if (index === screens.length - 1) {
      for (const url of found.splice(0)) {
        if (visited.has(url) || discovered >= config.discover.max) continue;
        visited.add(url);
        discovered += 1;
        const name = new URL(url).pathname + new URL(url).hash;
        screens.push({ name, route: { name, open: url } });
      }
    }
  }
  checkWidths(context, widths);
  if (shoot) {
    await checkBackHistory(context, toured);
    await checkNarrowMenu(context);
  }
  return toured;
};

/**
 * Enter in the toured dialogs. It may save (3.8.2), so it runs after every screen was read, and after
 * the typing too, whose dialogs open on the same records.
 */
const runEnter = async (context: RunContext): Promise<void> => {
  const { page, config, baseUrl, enterScreens } = context;
  for (const screen of enterScreens) {
    try {
      await reopen(page, config, screen, baseUrl);
      await checkEnter(context, screen);
      await checkLeftDialogs(context, screen.name);
    } catch {
      // A dialog an earlier Enter took away (its record was settled) has nothing to check.
    }
  }
};

export { declaredScreens, runEnter, runTour, SHELL };
