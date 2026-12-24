// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`) and
// in an engine's own jsdom tests: it must not reference anything outside its own body.

/**
 * The columns of the tables under `root` (default the page) that hold values typed by hand but say
 * neither how their cells are edited nor why not (TASARIM §6 "Hücre yerinde düzenlenir"), each as
 * `"table › column"`. A column says it with ui `DataTable`'s `edit` or `readOnly` (4.24). Read: the
 * columns of numbers and money, which ui marks `missing` itself, and those that show a phone number.
 * A table without ui's marks says nothing about them and is not read.
 */
const undeclaredCells = (root: ParentNode = document): string[] => {
  const PHONE = /(?:\+90|\b0)[\s(]*[2-5]\d{2}[\s)]*\d{3}\s*\d{2}\s*\d{2}\b/u;
  const clean = (value: string | null): string =>
    (value ?? "").replace(/\s+/gu, " ").trim();
  const found: string[] = [];
  for (const table of Array.from(root.querySelectorAll("table"))) {
    const headings = Array.from(
      table.querySelectorAll<HTMLTableCellElement>("thead th")
    );
    if (!headings.some((heading) => heading.hasAttribute("data-ui-edit")))
      continue;
    const rows = Array.from(table.tBodies).flatMap((body) =>
      Array.from(body.rows)
    );
    headings.forEach((heading, index) => {
      const mark = heading.getAttribute("data-ui-edit");
      const isOpen =
        mark === "missing" ||
        (mark === null &&
          rows.some((row) =>
            PHONE.test(clean(row.cells[index]?.textContent ?? ""))
          ));
      if (!isOpen) return;
      const name = clean(table.getAttribute("aria-label")) || "Tablo";
      const column =
        clean(heading.getAttribute("aria-label")) || clean(heading.textContent);
      found.push(`${name} › ${column || String(index + 1)}`);
    });
  }
  return [...new Set(found)];
};

export default undeclaredCells;
