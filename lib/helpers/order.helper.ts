import inspectMenus from "../probes/inspect-menus";
import type { MenuTriggers } from "../probes/inspect-menus";
import inspectOrder from "../probes/inspect-order";
import type { ContentEdges } from "../probes/inspect-order";
import inspectOverlap from "../probes/inspect-overlap";
import undeclaredCells from "../probes/undeclared-cells";
import type { Place, Theme } from "../types";
import type { RunContext } from "../types/run-context";
import { settle } from "./screen.helper";

const MESSAGES: Record<string, string> = {
  "layout.bare-content":
    "İçerik sayfa zemininde duruyor: alan, değer, toplam, liste ve araç çubuğu bir kartın içinde olmalı",
  "layout.touching-blocks": "Bloklar bitişik: aralarındaki boşluk ritimden az",
  "layout.overlap":
    "Yazı ya da düğme başka bir ögenin üstüne biniyor: ikisi de okunmuyor ya da tıklanmıyor",
  "layout.closed-cells":
    "Elle girilen sütun hücresinde düzenlenmiyor ve nedenini söylemiyor: `edit` ya da `readOnly` verin (TASARIM §6)",
  "layout.single-tab":
    "Tek sekmelik şerit: seçilecek bir şey yok, sekme gösterilmez",
  "link.reference-text":
    "Başka bir kaydın adı düz metin: tıklanınca o kaydın sayfası açılmalı (TASARIM §6)",
  "layout.clipped-placeholder":
    "Alanın yer tutucusu kesik: kullanıcı ipucunu tam okuyamıyor",
  "layout.card-padding":
    "Kartın içeriği kenara değiyor: yazı ve düğmeler kartın iç boşluğu kadar içeride durmalı",
  "layout.card-actions":
    "Yan yana kartların düğmeleri hizasız: eylem satırı kartın dibinde durmalı",
  "layout.card-heading":
    "Kartta sayfa boyunda başlık: kart başlığı 18 px'tir (title-4)",
  "layout.row-actions":
    "Satır işlemi tablonun sağ kenarına yaslanmıyor: düğmenin sağında boşluk kalmaz",
  "tabs.selected-hidden":
    "Seçili sekme şeridin görünen yerinde değil: şerit seçili sekmeye kaymış açılır",
  "layout.panel-primary":
    "Sekmenin ekleme düğmesi kartın içinde: sayfanın birincil düğmesinin yerinde (üst sağ) durmalı",
};

/** The page's edges per size, per screen: the content-width check compares them once the tour is done. */
type Widths = Map<string, Map<string, ContentEdges>>;

const PRINT = /yazdır|\bpdf\b/iu;

/** How many times a page the computer's own cursor came back over is read again. */
const POINTED_READS = 5;

/** The card, rhythm and overlap checks on one inspection; records the page's edges for the width check (light only, one per size). */
const checkOrder = async (
  context: RunContext,
  place: Place & { viewport: string; theme: Theme },
  widths: Widths
): Promise<void> => {
  const { page, config } = context;
  const options = {
    content: config.rules.content,
    shell: config.buttons.shell,
    rhythm: config.rules.rhythm,
    references: config.rules.references,
    cardPadding: config.rules.cardPadding,
    cardHeading: config.rules.cardHeading,
    cardRadius: config.rules.cardRadius,
    listPanel: config.rules.listPanel,
  };
  let order = await page.evaluate(inspectOrder, options);
  // 3.19.5: the pointer left before the shot, but a hand on the mouse brings it back before this is
  // read: what it lights up is no layout of the page.
  for (
    let read = 1;
    read < POINTED_READS && order.isPointed === true && order.issues.length > 0;
    read += 1
  ) {
    await page.mouse.move(-1, -1);
    await settle(page);
    order = await page.evaluate(inspectOrder, options);
  }
  const overlaps = await page.evaluate(inspectOverlap, undefined);
  for (const issue of [...order.issues, ...overlaps]) {
    context.log.add({
      ...place,
      check: issue.rule.startsWith("link.") ? "link" : "layout",
      rule: issue.rule,
      message: MESSAGES[issue.rule] as string,
      target: issue.target,
      detail: issue.detail,
    });
  }
  if (config.rules.cells) {
    for (const target of await page.evaluate(undeclaredCells, undefined))
      context.log.add({
        ...place,
        check: "layout",
        rule: "layout.closed-cells",
        message: MESSAGES["layout.closed-cells"] as string,
        target,
      });
  }
  if (order.edges === null) return;
  const sizes = widths.get(place.viewport) ?? new Map<string, ContentEdges>();
  sizes.set(place.screen, order.edges);
  widths.set(place.viewport, sizes);
};

/** Visible Yazdır: a menu that holds Yazdır or PDF while no Yazdır button is in sight. */
const checkPrint = async (
  context: RunContext,
  screen: string
): Promise<void> => {
  const { page } = context;
  const found = (await page.evaluate(inspectMenus, "triggers")) as MenuTriggers;
  if (found.hasVisiblePrint) return;
  for (let index = 0; index < found.count; index += 1) {
    let items: string[] = [];
    try {
      await page.locator(`[data-qa-more="${index}"]`).click({ timeout: 5000 });
      await settle(page);
      items = (await page.evaluate(inspectMenus, "items")) as string[];
    } catch {
      // A trigger that went away or cannot be clicked has nothing to read.
    }
    await page.keyboard.press("Escape");
    await settle(page);
    const print = items.find((label) => PRINT.test(label));
    if (print !== undefined) {
      context.log.add({
        screen,
        check: "layout",
        rule: "layout.hidden-print",
        message: `"${print}" yalnız menüde: görünür bir Yazdır düğmesi yok`,
        target: print,
      });
      return;
    }
  }
};

/** One title size: every page's title is as large as on most screens at that size. */
const checkTitles = (
  context: RunContext,
  viewport: string,
  screens: Map<string, ContentEdges>
): void => {
  const counts = new Map<number, number>();
  for (const { title } of screens.values())
    if (title !== undefined) counts.set(title, (counts.get(title) ?? 0) + 1);
  const usual = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  for (const [screen, { title = usual }] of screens) {
    if (Math.abs(title - usual) <= 0.5) continue;
    context.log.add({
      screen,
      viewport,
      check: "layout",
      rule: "layout.title-size",
      message:
        "Sayfa başlığının boyu öteki sayfalardan farklı: açıklaması olan sayfada da aynıdır",
      detail: `${title}px; çoğu ekran ${usual}px`,
    });
  }
};

/** One content width: every screen's page has the same left and right edges as most screens at that size. */
const checkWidths = (context: RunContext, widths: Widths): void => {
  for (const [viewport, screens] of widths) {
    checkTitles(context, viewport, screens);
    const counts = new Map<string, number>();
    for (const edges of screens.values()) {
      const key = `${edges.left}-${edges.right}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const [usual] = [...counts].sort((a, b) => b[1] - a[1])[0] as [
      string,
      number,
    ];
    const [left, right] = usual.split("-").map(Number) as [number, number];
    for (const [screen, edges] of screens) {
      if (
        Math.abs(edges.left - left) <= 2 &&
        Math.abs(edges.right - right) <= 2
      )
        continue;
      context.log.add({
        screen,
        viewport,
        check: "layout",
        rule: "layout.content-width",
        message:
          "Sayfanın genişliği öteki ekranlardan farklı: her sayfa içerik bölmesini aynı doldurur",
        detail: `${edges.left}..${edges.right} px; çoğu ekran ${left}..${right} px`,
      });
    }
  }
};

export type { Widths };
export { checkOrder, checkPrint, checkWidths };
