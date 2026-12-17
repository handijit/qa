// Runs inside the page under test; self-contained (see inspect-page.ts).

/** How long the page must stay still, and the longest wait. */
type SettleOptions = { quietMs: number; maxMs: number };

/**
 * Resolves once the page has had no DOM change for `quietMs` (or after `maxMs`), its fonts are
 * loaded and two frames have been painted: a screenshot or a measurement then sees the result.
 */
const settlePage = ({ quietMs, maxMs }: SettleOptions): Promise<boolean> =>
  new Promise<boolean>((resolve) => {
    const started = Date.now();
    let last = started;
    const observer = new MutationObserver(() => {
      last = Date.now();
    });
    observer.observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    // 2.6: a pane still scrolling (a smooth scroll to a chosen section) is not settled yet.
    const onScroll = (): void => {
      last = Date.now();
    };
    document.addEventListener("scroll", onScroll, true);
    const frame = (): Promise<void> =>
      new Promise((done) => requestAnimationFrame(() => done()));
    // 3.6: a screen that says it is loading (`aria-busy`, app-kit's skeleton while its data comes
    // from main) is not settled: no DOM changes while it waits, but its content is still to come.
    // Under load the wait outlasted the quiet time, so the tabs and rows were read before they
    // were drawn ("Sekmelerde Tümü yok"). Only a drawn busy mark counts.
    const isBusy = (): boolean =>
      Array.from(document.querySelectorAll('[aria-busy="true"]')).some(
        (element) => element.getClientRects().length > 0
      );
    const check = (): void => {
      const now = Date.now();
      const timedOut = now - started >= maxMs;
      if ((now - last < quietMs || isBusy()) && !timedOut) {
        setTimeout(check, Math.min(50, quietMs));
        return;
      }
      observer.disconnect();
      document.removeEventListener("scroll", onScroll, true);
      void document.fonts.ready
        .then(frame)
        .then(frame)
        .then(() => resolve(!timedOut));
    };
    setTimeout(check, Math.min(50, quietMs));
  });

export type { SettleOptions };
export default settlePage;
