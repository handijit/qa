import inspectLook from "../probes/inspect-look";
import type { LookIssue } from "../probes/inspect-look";
import unsaidCells from "../probes/unsaid-cells";
import type { CheckId, Place } from "../types";
import type { RunContext } from "../types/run-context";
import { dismissDialogs, inspect, settle } from "./screen.helper";
import type { ScreenRef } from "./screen.helper";

const MESSAGES: Record<LookIssue["rule"], string> = {
  "overflow.content": "İçerik alanı yana kayıyor: bir öğe alana sığmıyor",
  "contrast.text": "Yazı zemininde zor okunuyor",
  "layout.cell-alignment":
    "Sütun başlığı değerleriyle aynı hizada değil: ikisi de sola, sağa ya da ortaya yaslanır",
};

/** The look rules on one screen in one size and theme. */
const checkLook = async (context: RunContext, place: Place): Promise<void> => {
  const { page, config, log } = context;
  const issues = (await page.evaluate(inspectLook, {
    content: config.rules.content,
  })) as LookIssue[];
  for (const { rule, target, detail } of issues)
    log.add({
      ...place,
      check: rule.split(".")[0] as CheckId,
      rule,
      message: MESSAGES[rule],
      target,
      detail,
    });
  for (const target of await page.evaluate(unsaidCells, undefined))
    log.add({
      ...place,
      check: "layout",
      rule: "layout.unsaid-cells",
      message:
        'Hücre boş görünüyor ("Seçin" ya da "–"), oysa kaydın bu alanda değeri var: sütun değerin adını yazmıyor',
      target,
    });
};

/** A half screen on a common laptop: the menu is behind its button here. */
const NARROW = { width: 1024, height: 768 };

/**
 * The menu of a narrow window, once per run: every item the wide window has is there, on the screen or
 * behind the button that opens the menu. Desktop programs only.
 */
const checkNarrowMenu = async (context: RunContext): Promise<void> => {
  const { page, config, log } = context;
  if (config.app.surface !== "desktop") return;
  // The tour may end on an open dialog, and nothing behind one can be pressed.
  await dismissDialogs(page, config);
  const labels = async (): Promise<string[]> =>
    (await inspect(page, config)).menu.map(({ label }) => label);
  const wide = await labels();
  await config.app.setViewport(page, NARROW);
  await settle(page);
  let narrow = await labels();
  const opener = page.locator(`${config.rules.menuOpener} >> nth=0`);
  if (wide.some((label) => !narrow.includes(label))) {
    if ((await opener.count()) > 0) {
      await opener.click({ timeout: 5000 }).catch(() => undefined);
      await settle(page);
      narrow = await labels();
      await page.keyboard.press("Escape");
    }
    const missing = wide.filter((label) => !narrow.includes(label));
    if (missing.length > 0)
      log.add({
        screen: "Kabuk",
        viewport: `${String(NARROW.width)}x${String(NARROW.height)}`,
        check: "menu",
        rule: "menu.unreachable",
        message:
          "Dar pencerede menünün bazı maddelerine ulaşılamıyor: ne ekranda ne de menüyü açan düğmenin ardında",
        target: missing.join(", "),
      });
  }
  await config.app.setViewport(
    page,
    config.viewports[0] as (typeof config.viewports)[number]
  );
  await settle(page);
};

/** So short that nearly every list of the sample is cut. */
const CUT = 2;
/** What brings the rest of a list, or leads to all of it. */
const MORE = /^(daha fazla|tümü|hepsi)/iu;

/**
 * The `lists` phase: every declared screen is opened while the program's lists are answered two rows
 * long. A list that is cut says so: "Daha fazla göster", or its count on the screen; a list that goes
 * on reading by itself is never cut. Needs `electronHooks`' `limitLists`.
 */
const runLists = async (
  context: RunContext,
  screens: readonly ScreenRef[],
  open: (screen: ScreenRef) => Promise<void>
): Promise<void> => {
  const { page, config, log } = context;
  const { limitLists } = config.app;
  if (limitLists === undefined)
    throw new TypeError(
      'runQa: the "lists" check needs app.limitLists (electronHooks gives it)'
    );
  try {
    for (const screen of screens.filter(({ dialog }) => dialog === undefined)) {
      await limitLists(page, CUT);
      try {
        await open(screen);
      } catch {
        // The tour says which screens do not open.
        continue;
      }
      const cuts = await limitLists(page, CUT);
      const { texts, controls } = await inspect(page, config);
      if (controls.some(({ label }) => MORE.test(label))) continue;
      const said = texts.map(({ text }) => text).join(" ");
      for (const { channel, shown, total } of cuts) {
        const count = total.toLocaleString("tr-TR");
        if (new RegExp(`(?<![\\d.,])${count}(?![\\d]|[.,]\\d)`, "u").test(said))
          continue;
        log.add({
          screen: screen.name,
          check: "list",
          rule: "list.cut",
          message:
            'Kesilen liste kesildiğini söylemiyor: ne "Daha fazla göster" var ne de kaç kayıt olduğu yazıyor',
          target: channel,
          detail: `${String(total)} kayıttan ${String(shown)} tanesi`,
        });
      }
    }
  } finally {
    await limitLists(page, null);
  }
};

export { checkLook, checkNarrowMenu, runLists };
