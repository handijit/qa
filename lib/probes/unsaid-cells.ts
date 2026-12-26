// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`) and
// in an engine's own jsdom tests: it must not reference anything outside its own body.

/**
 * The columns of the tables under `root` (default the page) with a cell that reads as empty ("Seçin", "–")
 * though its row holds a value: the column does not name it. Each as `"table › column"`, from the mark ui's
 * editable cells carry (4.26, `data-ui-cell-unsaid`); a table of an older ui says nothing about it.
 */
const unsaidCells = (root: ParentNode = document): string[] => {
  const clean = (value: string | null | undefined): string =>
    (value ?? "").replace(/\s+/gu, " ").trim();
  const found = Array.from(
    root.querySelectorAll<HTMLElement>("td [data-ui-cell-unsaid]")
  ).map((mark) => {
    const cell = mark.closest("td") as HTMLTableCellElement;
    const table = cell.closest("table") as HTMLTableElement;
    const heading =
      table.querySelectorAll<HTMLTableCellElement>("thead th")[cell.cellIndex];
    const column =
      clean(heading?.getAttribute("aria-label")) || clean(heading?.textContent);
    return `${clean(table.getAttribute("aria-label")) || "Tablo"} › ${
      column || String(cell.cellIndex + 1)
    }`;
  });
  return [...new Set(found)];
};

export default unsaidCells;
