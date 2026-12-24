import inspectForm from "../probes/inspect-form";
import type { FormReading } from "../probes/inspect-form";
import inspectNav from "../probes/inspect-nav";
import type { NavInspection } from "../probes/inspect-nav";
import watchMutations from "../probes/watch-mutations";
import type { RunContext } from "../types/run-context";
import { inspect, openWith, reopen, settle } from "./screen.helper";
import type { ScreenRef } from "./screen.helper";

// TASARIM §2 and §5: a desktop program's screens each have Back,
// which walks the history; a crumb carries no arrow; Enter in a dialog's one-line field runs its
// main action, and a refused save focuses the first invalid field.

// TASARIM §2 "Menü mü, Ayarlar mı": Ayarlar's closed list, as app-kit's `SettingsPage` names it.
// app-kit's own test holds its list to this one, so a section born there is known here first.
const SETTINGS_NAMES: readonly string[] = Object.freeze([
  "Firma",
  "Mesaj metinleri",
  "Belge serileri",
  "Belge seçenekleri",
  "Görünüm",
  "Cihazlar",
  "İçe ve dışa aktarma",
  "Yedekleme",
  "Örnek veri",
  "Lisans",
]);

const readNav = (context: RunContext): Promise<NavInspection> =>
  context.page.evaluate(inspectNav, {
    back: context.config.rules.back,
    crumb: context.config.rules.crumb,
    settings: context.config.rules.settings,
    settingsNames: SETTINGS_NAMES,
  }) as Promise<NavInspection>;

/** Back on one screen: Back is there; the crumb has no arrow; Ayarlar has only its own sections. Desktop programs only. */
const checkScreenNav = async (
  context: RunContext,
  screen: string
): Promise<void> => {
  if (context.config.app.surface !== "desktop") return;
  const nav = await readNav(context);
  if (nav.back === null && !nav.hasDialog) {
    context.log.add({
      screen,
      check: "nav",
      rule: "nav.back-missing",
      message:
        "Ekranda Geri düğmesi yok: her ekran geçmişte bir önceki ekrana dönen Geri düğmesini taşır",
    });
  }
  if (nav.crumbArrow !== null) {
    context.log.add({
      screen,
      check: "nav",
      rule: "nav.crumb-arrow",
      message:
        "Sayfa yolunda ok var: sayfa yolu oksuz bağlantıdır, geri dönmek Geri düğmesinin işidir",
      target: nav.crumbArrow,
    });
  }
  for (const section of nav.unknownSections)
    context.log.add({
      screen,
      check: "nav",
      rule: "settings.unknown-section",
      message:
        'Ayarlar\'da kapalı listede olmayan bölüm: asıl kayıt menü maddesi, küçük liste ilgili sayfanın sekmesi, kural o sayfanın "Kurallar" sekmesidir (TASARIM §2)',
      target: section,
    });
};

/**
 * Back once per run: open a menu screen, then another, press Back: the first one is on screen again
 * (the history, not a fixed parent). Desktop programs with two menu screens of different headings.
 */
const checkBackHistory = async (
  context: RunContext,
  screens: readonly ScreenRef[]
): Promise<void> => {
  const { page, config, baseUrl } = context;
  if (config.app.surface !== "desktop") return;
  const menu = screens.filter(
    (screen) =>
      screen.tab === undefined &&
      screen.dialog === undefined &&
      typeof screen.route.open === "object"
  );
  const [first, second] = menu;
  if (first === undefined || second === undefined) return;
  try {
    await reopen(page, config, first, baseUrl);
    const from = (await inspect(page, config)).heading;
    await openWith(page, config, second.route.open, baseUrl);
    const to = (await inspect(page, config)).heading;
    if (from === to) return;
    await page
      .locator(`${config.rules.back} >> nth=0`)
      .click({ timeout: 5000 });
    await settle(page);
    const back = (await inspect(page, config)).heading;
    if (back === from) return;
    context.log.add({
      screen: second.name,
      check: "nav",
      rule: "nav.back-history",
      message: `Geri bir önceki ekrana dönmüyor: "${first.name}" ekranından "${second.name}" ekranına geçip Geri'ye basınca "${back}" açıldı`,
      target: config.rules.back,
    });
  } catch (error) {
    context.log.add({
      screen: second.name,
      check: "nav",
      rule: "nav.back-history",
      message: `Geri denenemedi: ${(error as Error).message.split("\n")[0]}`,
      target: config.rules.back,
    });
  }
};

/**
 * Enter on a dialog screen, while its dialog is open: Enter in its first one-line field does
 * something (saves, or shows the errors); when the dialog stays with errors, the focus is on the
 * first invalid field. Runs after the tour (3.8.2): Enter may save.
 */
const checkEnter = async (
  context: RunContext,
  screen: ScreenRef
): Promise<void> => {
  const { page } = context;
  const marked = (await page.evaluate(inspectForm, {
    action: "mark",
  })) as FormReading;
  if (marked.field === null) return;
  await page.locator("[data-qa-enter]").click({ timeout: 5000 });
  await page.evaluate(watchMutations, "arm");
  await page.keyboard.press("Enter");
  await settle(page);
  const changes = await page.evaluate(watchMutations, "read");
  const after = (await page.evaluate(inspectForm, {
    action: "read",
  })) as FormReading;
  if (changes === 0 && after.isOpen) {
    context.log.add({
      screen: screen.name,
      check: "form",
      rule: "form.enter-no-action",
      message: `"${marked.field}" alanında Enter hiçbir şey yapmadı: tek satırlık alanda Enter formun ana eylemini çalıştırır`,
      target: marked.field,
    });
    return;
  }
  if (after.isOpen && after.hasInvalid && !after.isFocusOnFirstInvalid) {
    context.log.add({
      screen: screen.name,
      check: "form",
      rule: "form.enter-focus",
      message:
        "Kaydedilemeyen formda odak ilk hatalı alana gitmedi: hatalar görünür ve odak ilk hatalı alana geçer",
      target: marked.field,
    });
  }
};

/** Whether the open dialog of a dialog screen has a one-line field for the Enter check. */
const hasEnterField = async (
  context: RunContext,
  screen: ScreenRef
): Promise<boolean> => {
  if (screen.dialog === undefined) return false;
  const marked = (await context.page.evaluate(inspectForm, {
    action: "mark",
  })) as FormReading;
  return marked.field !== null;
};

export {
  checkBackHistory,
  checkEnter,
  checkScreenNav,
  hasEnterField,
  SETTINGS_NAMES,
};
