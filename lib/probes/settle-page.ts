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
    const check = (): void => {
      const now = Date.now();
      const timedOut = now - started >= maxMs;
      if (now - last < quietMs && !timedOut) {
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
