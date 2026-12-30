// Runs inside the page under test; self-contained (see inspect-page.ts).
//
// A strip of tabs stands still: pressing a tab changes what is under the strip, never the strip. The
// tabs are pressed here, in the page, so the first frame after the press is read too: a count that is
// gone for a blink moves every tab after it, and is back before a reading from outside.

//
// The frame around the page is read with it: the search in the top bar stands still too, the pane that
// scrolls ends where the figures at the foot begin, and `main` around it never scrolls beside it.

type WatchTabsOptions = {
  /** How long the strip is watched after each press, and for how many frames at the least. */
  watchMs: number;
  frames: number;
  /** How long a strip may take to be calm before its first press. */
  calmMs: number;
  /** The strips before this one were watched already: on a tab's screen the page's own is. */
  from: number;
};

/** Where the search of the top bar stands. */
type Place = { x: number; w: number };

type TabsWatch = {
  issues: TabsIssue[];
  /** Null: the program has no search in its top bar. */
  search: Place | null;
};

type TabsIssue = {
  rule:
    | "layout.tabs-move"
    | "layout.tab-count"
    | "layout.search-moves"
    | "layout.second-scroll"
    | "layout.pane-gap";
  /** The pressed tab; empty: the page as it opened. */
  target: string;
  detail: string;
};

const watchTabs = async ({
  watchMs,
  frames,
  calmMs,
  from,
}: WatchTabsOptions): Promise<TabsWatch> => {
  /** Half a device pixel and the rounding of a rectangle. */
  const SLACK = 0.6;
  type Tab = { name: string; count: string; x: number; y: number; w: number };

  const frame = (): Promise<void> =>
    new Promise((done) => requestAnimationFrame(() => done()));
  const wait = (ms: number): Promise<void> =>
    new Promise((done) => setTimeout(done, ms));
  const strips = (): Element[] =>
    Array.from(document.querySelectorAll('[role="tablist"]')).filter(
      (strip) =>
        strip.getClientRects().length > 0 &&
        strip.closest('dialog, [role="dialog"]') === null
    );
  const tabsOf = (index: number): HTMLElement[] =>
    Array.from(
      strips()[index]?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []
    );
  const read = (index: number): Tab[] =>
    tabsOf(index).map((tab) => {
      const text = String(tab.textContent).replace(/\s+/gu, " ").trim();
      const count = /\(?\d[\d.]*\+?\)?$/u.exec(text)?.[0] ?? "";
      const { x, y, width } = tab.getBoundingClientRect();
      // A strip that does not fit scrolls itself to the chosen tab: that is no move.
      let scrolled = 0;
      for (let node = tab.parentElement; node; node = node.parentElement)
        scrolled += node.scrollLeft;
      return {
        name: text.slice(0, text.length - count.length).trim(),
        count,
        x: x + scrolled,
        y,
        w: width,
      };
    });
  const round = (value: number): string =>
    String(Math.round(value * 10) / 10).replace(".", ",");

  /** What is wrong in one frame: the greatest move, and the counts that are gone. */
  const compare = (
    base: Tab[],
    now: Tab[]
  ): { by: number; move: string; lost: string } => {
    if (
      now.length !== base.length ||
      now.some(({ name }, index) => name !== base[index]?.name)
    )
      return {
        by: Infinity,
        move:
          now.length === 0
            ? "şerit ekrandan gitti"
            : `şeritteki sekmeler değişti: ${now.map(({ name }) => name).join(", ")}`,
        lost: "",
      };
    let by = 0;
    let move = "";
    const lost: string[] = [];
    now.forEach((tab, index) => {
      const was = base[index] as Tab;
      if (was.count !== "" && tab.count === "") lost.push(tab.name);
      for (const [axis, before, after] of [
        ["yatay", was.x, tab.x],
        ["dikey", was.y, tab.y],
        ["genişlik", was.w, tab.w],
      ] as const) {
        const change = Math.abs(after - before);
        if (change <= Math.max(SLACK, by)) continue;
        by = change;
        move = `"${tab.name}" ${axis} ${round(before)} → ${round(after)} px`;
      }
    });
    return { by, move, lost: lost.join(", ") };
  };

  const issues: TabsIssue[] = [];
  const found = (rule: TabsIssue["rule"], target: string, detail: string) =>
    void issues.push({ rule, target, detail });
  const searchPlace = (): Place | null => {
    const box = document.querySelector(".hd-shell-bar__search");
    if (box === null || box.getClientRects().length === 0) return null;
    const { x, width } = box.getBoundingClientRect();
    return { x, w: width };
  };
  let search: Place | null;
  /** The pane that scrolls: each open tab of the shell keeps its own, one of them is drawn. */
  const shownPane = (): Element | undefined =>
    Array.from(document.querySelectorAll(".hd-app-shell__content")).find(
      (each) => each.getClientRects().length > 0
    );
  /** The page's frame as it stands after a press (`target`) or as it opened. */
  const readFrame = (target: string): void => {
    const pane = shownPane();
    if (pane === undefined) return;
    const main = pane.closest("main");
    if (main !== null && main.scrollHeight > main.clientHeight + 1)
      found(
        "layout.second-scroll",
        target,
        `${round(main.scrollHeight)} > ${round(main.clientHeight)} px`
      );
    const foot = document.querySelector(".hd-status-bar");
    if (foot === null) return;
    const gap =
      foot.getBoundingClientRect().top - pane.getBoundingClientRect().bottom;
    if (Math.abs(gap) > 1) found("layout.pane-gap", target, `${round(gap)} px`);
  };
  // A scroll bar that takes room, as on Windows: a longer or shorter page must not move the strip.
  // A sheet, not a `<style>`: the programs' policy (style-src 'self') refuses that one.
  const bars = new CSSStyleSheet();
  bars.replaceSync(
    "* { scrollbar-width: auto !important; } ::-webkit-scrollbar { width: 15px; height: 0; }"
  );
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, bars];
  try {
    await wait(calmMs);
    search = searchPlace();
    readFrame("");
    // The strip of a page first, then the one a tab of it holds.
    for (let index = from; index < strips().length; index += 1) {
      // Nobody presses a strip scrolled out of sight, and a shorter page would bring it back by itself.
      const pane = shownPane();
      if (pane !== undefined) pane.scrollTop = 0;
      const base = read(index);
      if (base.length < 2) continue;
      const chosen = Math.max(
        tabsOf(index).findIndex(
          (tab) => tab.getAttribute("aria-selected") === "true"
        ),
        0
      );
      for (const [at, { name }] of base.entries()) {
        const tab = tabsOf(index)[at];
        if (tab === undefined || tab.matches(":disabled, [aria-disabled=true]"))
          continue;
        tab.click();
        let worst = { by: 0, move: "" };
        let lost = "";
        let moved: Place | null = null;
        const until = Date.now() + watchMs;
        for (let at = 0; at < frames || Date.now() < until; at += 1) {
          await frame();
          const place = searchPlace() ?? { x: Infinity, w: 0 };
          if (
            search !== null &&
            (Math.abs(place.x - search.x) > SLACK ||
              Math.abs(place.w - search.w) > SLACK)
          )
            moved = place;
          const seen = compare(base, read(index));
          if (seen.by > worst.by) worst = seen;
          if (seen.lost.length > lost.length) lost = seen.lost;
        }
        if (worst.move !== "") found("layout.tabs-move", name, worst.move);
        if (lost !== "") found("layout.tab-count", name, lost);
        if (moved !== null && search !== null)
          found(
            "layout.search-moves",
            name,
            moved.x === Infinity
              ? "arama kutusu gitti"
              : `${round(search.x)}/${round(search.w)} → ${round(moved.x)}/${round(moved.w)} px`
          );
        // Said once, for the page as it opened.
        if (
          !issues.some(
            ({ rule }) =>
              rule === "layout.second-scroll" || rule === "layout.pane-gap"
          )
        )
          readFrame(name);
      }
      tabsOf(index)[chosen]?.click();
      await wait(calmMs);
    }
  } finally {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
      (sheet) => sheet !== bars
    );
  }
  return { issues, search };
};

export type { TabsIssue, TabsWatch, WatchTabsOptions };
export default watchTabs;
