import leftDialogs from "../probes/left-dialogs";
import type { LeftDialog } from "../probes/left-dialogs";
import watchTabs from "../probes/watch-tabs";
import type { TabsIssue, TabsWatch } from "../probes/watch-tabs";
import type { RunContext } from "../types/run-context";
import type { ScreenRef } from "./screen.helper";

/** How long a tab come back to may take to draw the dialog left in it. */
const LEFT_MS = 400;
const WATCH = { watchMs: 420, frames: 12, calmMs: 350 };

const MESSAGES: Record<TabsIssue["rule"], string> = {
  "layout.tabs-move":
    "Sekmeye basınca şerit ya da sekmeler yerinden oynuyor: yalnız şeridin altındaki içerik değişir",
  "layout.tab-count":
    "Sekmeye basınca sekmelerin bilinen sayısı siliniyor: yenisi gelene dek eskisi durur",
  "layout.search-moves":
    "Üst satırdaki arama kutusu yerinden oynuyor ya da genişliği değişiyor: her sayfada aynı yerde durur",
  "layout.second-scroll":
    "Sayfada iç içe iki kaydırma çubuğu var: yalnız içerik alanı kayar, onu saran main kaymaz",
  "layout.pane-gap":
    "Kayan alanın altı alt barın üstünde bitmiyor: arada boş bir bant kalıyor ya da içerik barın altına giriyor",
};
/** Half a device pixel and the rounding of a rectangle. */
const SLACK = 0.6;

/** Where the search stands on the first page that has it. */
type SearchPlaces = {
  first: (NonNullable<TabsWatch["search"]> & { on: string }) | null;
};

/**
 * Every tab of the open screen is pressed, once per run: the strip and the search over it stand still,
 * on every page in the same place, and the page has one scrollbar down to the figures (3.27).
 */
const checkTabs = async (
  { page, log }: RunContext,
  screen: ScreenRef,
  places: SearchPlaces
): Promise<void> => {
  if (screen.dialog !== undefined) return;
  let watched: TabsWatch;
  try {
    watched = (await page.evaluate(watchTabs, {
      ...WATCH,
      from: screen.tab === undefined ? 0 : 1,
    })) as TabsWatch;
  } catch {
    // A tab that loads another page has no strip to keep.
    return;
  }
  const { search } = watched;
  const issues = [...watched.issues];
  if (search !== null) {
    places.first ??= { ...search, on: screen.name };
    const { x, w, on } = places.first;
    if (Math.abs(search.x - x) > SLACK || Math.abs(search.w - w) > SLACK)
      issues.push({
        rule: "layout.search-moves",
        target: "",
        detail: `${on}: ${String(Math.round(x))}/${String(Math.round(w))}, burada ${String(Math.round(search.x))}/${String(Math.round(search.w))} px`,
      });
  }
  for (const { rule, target, detail } of issues)
    log.add({
      screen: screen.name,
      check: "layout",
      rule,
      message: MESSAGES[rule],
      target,
      detail,
    });
};

/**
 * After work that may have saved and gone to another tab (a task, an Enter): each tab left behind is
 * shown again and has no dialog open (3.27). Without a strip of open tabs there is nothing to read.
 */
const checkLeftDialogs = async (
  { page, log }: RunContext,
  screen: string
): Promise<void> => {
  let left: LeftDialog[];
  try {
    left = (await page.evaluate(leftDialogs, {
      waitMs: LEFT_MS,
    })) as LeftDialog[];
  } catch {
    // A tab that loads another page is left with it.
    return;
  }
  for (const { tab, title } of left)
    log.add({
      screen,
      check: "nav",
      rule: "nav.dialog-left",
      message:
        "Dönülen sekmede pencere hâlâ açık: kaydedip başka ekrana giden pencere önce kapanır, yoksa aynı form ikinci kez kaydedilir",
      target: title,
      detail: `"${tab}" sekmesi`,
    });
};

export type { SearchPlaces };
export { checkLeftDialogs, checkTabs };
