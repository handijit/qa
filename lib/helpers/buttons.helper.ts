import scanText from "../modules/scan-text";
import type { ControlInfo, PageInspection } from "../probes/inspect-page";
import isShown from "../probes/is-shown";
import watchMutations from "../probes/watch-mutations";
import type { RunContext } from "../types/run-context";
import { recordProblems } from "./problems.helper";
import { closeNotices, inspect, reopen, settle } from "./screen.helper";
import type { ScreenRef } from "./screen.helper";

const HOVER = { timeout: 2000 };
const CLICK = { timeout: 5000 };
// A click whose control was drawn anew is tried once more on the new node.
const CLICK_TRIES = 2;
// Playwright's words for a page, context or browser that no longer exists.
const CLOSED = /has been closed|Target closed|crashed/i;

const isSkipped = (
  label: string,
  skip: readonly (string | RegExp)[]
): boolean =>
  skip.some((pattern) =>
    typeof pattern === "string"
      ? label.toLocaleLowerCase("tr-TR") === pattern.toLocaleLowerCase("tr-TR")
      : pattern.test(label)
  );

/** The technical-trace and term messages a screen shows; new ones after a click are its doing. */
const textMessages = (
  context: RunContext,
  texts: { text: string; where: string }[]
): Set<string> =>
  new Set(
    scanText(texts, {
      terms: context.config.terms,
      allow: context.config.allow,
      formats: [],
    }).map(({ message }) => message)
  );

const placeOf = ({ url, activeNav }: PageInspection): string =>
  `${url}\u0000${activeNav}`;

// What a label says beyond the screen's name: counts, arrows, and the link phrases of a tile
// ("Açık 0 Listeyi gör →" names "Açık").
const NOISE = /(?<![\p{L}\p{N}])\(?\d[\d.,]*\)?(?![\p{L}\p{N}])|[→←›‹»«↗]/gu;
const PHRASES =
  /(?<![\p{L}])(?:listeyi gör|tümünü gör|hepsini gör|listeye git|tümü)(?![\p{L}])/gu;
const squeeze = (value: string): string => value.replace(/\s+/gu, " ").trim();
const words = (value: string): string => {
  const plain = squeeze(value.toLocaleLowerCase("tr-TR").replace(NOISE, " "));
  // A label that is only a phrase ("Tümü") keeps it: it is the name then.
  const named = squeeze(plain.replace(PHRASES, " "));
  return named === "" ? plain : named;
};

/**
 * The screen carries the expected name: its heading, its current menu item, a section marked
 * current or a selected tab is that name, or one holds the other ("Yeni iş emri" lands on "İş emri"; "Anahtar gir" on "Ayarlar" does not).
 */
// "Müşteriye git", "Siparişe dön": the go-verb names the place by its dative ("müşteriye"); the
// place is the noun without it ("müşteri", which "Müşteriler" holds) (3.2.3).
const GO = /\s+(?:git|dön|geç)$/u;
const placeNamed = (label: string): string =>
  GO.test(label) ? label.replace(GO, "").replace(/y?[ea]$/u, "") : label;

const landsOn = (expected: string, landed: PageInspection): boolean => {
  const want = placeNamed(words(expected));
  return [landed.heading, landed.activeNav, ...landed.marked]
    .map(words)
    .some(
      (have) =>
        have !== "" &&
        want !== "" &&
        (have.includes(want) || want.includes(have))
    );
};

/** Under the same heading a radio is now chosen that was not: a day of the month opened the day. */
const isOtherView = (
  before: readonly ControlInfo[],
  after: readonly ControlInfo[]
): boolean =>
  after.some(
    ({ key, passive }) =>
      passive === true &&
      before.some((each) => each.key === key && each.passive !== true)
  );

/**
 * Puts a toggle back the way it was: the same control clicked again, or a radio's group's
 * chosen one; a setting the sentinel switched must not stay switched for the tasks after it.
 */
const restore = async (
  context: RunContext,
  place: { screen: string },
  control: ControlInfo,
  after: PageInspection
): Promise<void> => {
  const { page, config, log } = context;
  const backKey = control.restoreKey ?? control.key;
  const expected = control.restoreKey === undefined ? control.state : "true";
  const back = after.controls.find(({ key }) => key === backKey);
  let restored = false;
  if (back !== undefined) {
    try {
      await page
        .locator(`[data-qa-control="${after.controls.indexOf(back)}"]`)
        .click(CLICK);
      await settle(page);
      const now = (await inspect(page, config)).controls.find(
        ({ key }) => key === backKey
      );
      restored = now?.state === expected;
    } catch {
      // Reported below: the state stays changed.
    }
  }
  if (!restored) {
    log.add({
      ...place,
      check: "button",
      rule: "button.not-restored",
      message: "Tıklamayla değişen durum geri alınamadı",
      target: control.label,
    });
  }
};

/**
 * Clicks every enabled control of one screen, each from a fresh start of the screen, and
 * records a click that changes nothing (no DOM change, no navigation, no popup, download, file
 * chooser or native dialog), fails, raises an error or brings a technical text up. Shell
 * controls already clicked on an earlier screen are left out, and so is what a table's rows
 * repeat. What is not pressed is said: a screen that did not open, controls over the most of a
 * screen. Returns false when the page is gone (a control
 * closed it): the sentinel stops there.
 */
const clickScreen = async (
  context: RunContext,
  screen: ScreenRef,
  shellDone: Set<string>
): Promise<boolean> => {
  const { page, config, log, session } = context;
  const place = { screen: screen.name };
  try {
    // The last screen's notice is not this one's control: it would be pressed after the others.
    await closeNotices(page);
    await reopen(page, config, screen, context.baseUrl);
  } catch (error) {
    // It opened for the tour, which hands on no screen it could not open.
    log.add({
      ...place,
      check: "button",
      rule: "button.unopened",
      message: `Ekran açılamadı, düğmelerine basılmadı: ${(error as Error).message.split("\n")[0]}`,
    });
    return true;
  }
  const all = (await inspect(page, config)).controls.filter(
    ({ key, label, inShell, passive, repeated }) =>
      passive !== true &&
      repeated !== true &&
      !isSkipped(label, config.buttons.skip) &&
      !(inShell && shellDone.has(key))
  );
  const controls = all.slice(0, config.buttons.maxPerScreen);
  const left = all.slice(controls.length);
  if (left.length > 0) {
    log.add({
      ...place,
      check: "button",
      rule: "button.over-limit",
      message: `${left.length} düğmeye basılmadı: ekranda ${all.length} düğme var, sınır ${config.buttons.maxPerScreen}`,
      detail: left
        .slice(0, 5)
        .map(({ label }) => label)
        .join(", "),
    });
  }
  for (const { key, inShell } of controls) if (inShell) shellDone.add(key);

  for (const [index, control] of controls.entries()) {
    const cause = `"${control.label}" tıklanınca`;
    try {
      if (index > 0) await reopen(page, config, screen, context.baseUrl);
      // The control is found by its key and tagged right before each click, after the hover
      // and the settle: a screen still drawing (a list or its counts arriving late, under load)
      // redraws while it settles, and a tag taken before that may sit on a node the app has
      // dropped or hidden; the click then waits its whole timeout on it (3.2.2, 3.6).
      let before = await inspect(page, config);
      let target = before.controls.find(({ key }) => key === control.key);
      if (target === undefined) continue;
      let known = textMessages(context, before.texts);
      // Effects outside the DOM: the page's (popup, download, dialog) and main's (3.3.2).
      const effectsNow = async (): Promise<number> =>
        session.effects + ((await config.app.nativeEffects?.(page)) ?? 0);
      let effects = await effectsNow();
      let failure: Error | null = null;
      let isGone = false;
      for (let attempt = 0; attempt < CLICK_TRIES; attempt += 1) {
        if (attempt > 0) {
          await settle(page);
          before = await inspect(page, config);
        }
        const hovered = before.controls.find(({ key }) => key === control.key);
        if (hovered === undefined) {
          isGone = true;
          break;
        }
        await page
          .locator(`[data-qa-control="${before.controls.indexOf(hovered)}"]`)
          .hover(HOVER)
          .catch(() => undefined);
        await settle(page);
        before = await inspect(page, config);
        const fresh = before.controls.find(({ key }) => key === control.key);
        // Chosen by an earlier press the program remembers (a calendar's day view): nothing to press.
        if (fresh === undefined || fresh.passive === true) {
          isGone = true;
          break;
        }
        target = fresh;
        const selector = `[data-qa-control="${before.controls.indexOf(target)}"]`;
        session.drain();
        known = textMessages(context, before.texts);
        effects = await effectsNow();
        await page.evaluate(watchMutations, "arm");
        try {
          await page.locator(selector).click(CLICK);
          failure = null;
          break;
        } catch (error) {
          failure = error as Error;
          // Only a control whose node went away or was hidden while the click waited is read
          // and tried again; one that is there, drawn, and cannot be clicked (covered, never
          // enabled) is the finding.
          if (
            CLOSED.test(failure.message) ||
            (await page.evaluate(isShown, selector))
          )
            break;
        }
      }
      // Drawn away for good (a row that left the list): nothing to judge. A notice's time may also
      // run out between the last reading and the press, which then waits for a node that is gone;
      // any other control that goes while it is pressed stays a finding.
      if (isGone && (failure === null || target.inNotice === true)) continue;
      if (failure !== null) {
        log.add({
          ...place,
          check: "button",
          rule: "button.failed",
          message: `Tıklanamadı: ${failure.message.split("\n")[0]}`,
          target: control.label,
        });
        continue;
      }
      await settle(page);
      const changes = await page.evaluate(watchMutations, "read");
      // A click that went to another screen is judged there, by the tour, except for where it
      // landed: the screen must be the one the control names.
      const landed = await inspect(page, config);
      const after = landed.url === before.url ? landed : null;
      // Moved: another address, or the menu marks another item as current.
      if (placeOf(landed) !== placeOf(before)) {
        const expected = config.targets[control.label];
        const generic =
          expected === undefined &&
          config.genericVerbs.some(
            (verb) => words(verb) === words(control.label)
          );
        if (generic) {
          // "Aç" names no screen, but must open one: a row's "Aç" lands on its record.
          if (words(landed.heading) === words(before.heading)) {
            log.add({
              ...place,
              check: "button",
              rule: "button.wrong-target",
              message: "Açılan bir ekran yok: başlık değişmedi",
              target: control.label,
              detail: `başlık "${landed.heading}", menü "${landed.activeNav}"`,
            });
          }
        } else if (
          // A tour's name says what is learned, not a screen; the tours' own check runs its steps.
          target.startsTour !== true &&
          // "Bugün sekmesini kapat" names the tab that goes, not the one that is shown then.
          target.closesTab !== true &&
          !landsOn(expected ?? control.label, landed)
        ) {
          log.add({
            ...place,
            check: "button",
            rule: "button.wrong-target",
            message: `Gittiği ekran "${expected ?? control.label}" değil`,
            target: control.label,
            detail: `başlık "${landed.heading}", menü "${landed.activeNav}"`,
          });
        }
      }
      // A native checkbox's tick changes no attribute: its state is read, not watched.
      const pressed = after?.controls.find(({ key }) => key === target.key);
      // A day of a calendar is marked and opens its list: another screen, nothing to put back.
      const hasLeft =
        pressed === undefined &&
        (landed.heading !== before.heading ||
          isOtherView(before.controls, landed.controls));
      const toggled =
        target.state !== undefined &&
        after !== null &&
        !hasLeft &&
        pressed?.state !== target.state;
      if (
        changes === 0 &&
        placeOf(landed) === placeOf(before) &&
        after !== null &&
        (await effectsNow()) === effects &&
        !toggled
      ) {
        log.add({
          ...place,
          check: "button",
          rule: "button.no-effect",
          message: "Tıklamanın görünür sonucu yok",
          target: control.label,
        });
      }
      recordProblems(context, place, cause);
      if (after === null) continue;
      for (const issue of scanText(after.texts, {
        terms: config.terms,
        allow: config.allow,
        formats: [],
      })) {
        if (!known.has(issue.message))
          log.add({ ...place, ...issue, target: cause });
      }
      if (toggled) await restore(context, place, target, after);
    } catch (error) {
      const message = (error as Error).message.split("\n")[0] as string;
      recordProblems(context, place, cause);
      if (CLOSED.test(message)) {
        // The page is gone: every later click would fail the same way.
        log.add({
          ...place,
          check: "error",
          rule: "error.crash",
          message: `Sayfa kapandı: ${message}`,
          target: cause,
        });
        return false;
      }
      log.add({
        ...place,
        check: "button",
        rule: "button.failed",
        message: `Denetim sınanamadı: ${message}`,
        target: control.label,
      });
    }
  }
  return true;
};

/** The every-button sentinel over the toured screens (TASARIM.md section 12). */
const runButtons = async (
  context: RunContext,
  screens: readonly ScreenRef[]
): Promise<void> => {
  const shellDone = new Set<string>();
  for (const screen of screens) {
    if (!(await clickScreen(context, screen, shellDone))) return;
  }
};

export { runButtons };
