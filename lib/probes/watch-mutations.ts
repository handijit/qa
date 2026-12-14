// Runs inside the page under test; self-contained (see inspect-page.ts).

/** The in-page mutation watch the sentinel arms before a click and reads after it. */
type MutationWatch = { count: number; observer: MutationObserver };

/** Window with the sentinel's watch. */
type WatchedWindow = Window & { __hdQaWatch?: MutationWatch };

/**
 * Arms (`"arm"`) or reads and stops (`"read"`) a count of the page's DOM changes. The gates'
 * own `data-qa-*` marks are not changes. Reading an unarmed watch gives 0.
 */
const watchMutations = (action: "arm" | "read"): number => {
  const host = window as WatchedWindow;
  host.__hdQaWatch?.observer.disconnect();
  if (action === "read") {
    const count = host.__hdQaWatch?.count ?? 0;
    delete host.__hdQaWatch;
    return count;
  }
  const watch: MutationWatch = {
    count: 0,
    observer: new MutationObserver((records) => {
      watch.count += records.filter(
        (record) => !(record.attributeName ?? "").startsWith("data-qa-")
      ).length;
    }),
  };
  watch.observer.observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  host.__hdQaWatch = watch;
  return 0;
};

export type { MutationWatch };
export default watchMutations;
