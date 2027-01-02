// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports nothing.

/** Two things drawn over each other. */
type OverlapIssue = {
  rule: "layout.overlap";
  /** The two elements, the first pairs only. */
  target: string;
  /** How many pairs, and the largest shared area. */
  detail: string;
};

/**
 * Visible text and controls drawn over each other: a column too narrow for what is in it, a
 * negative margin, a fixed height. What is meant to lie over the page is no finding: a dialog, a
 * menu, a sticky header or a badge is positioned and has its own ground, and a unit or an icon is
 * placed over a field. Text placed over other text without a ground of its own is one: neither can be
 * read. With a dialog open only the dialog is read.
 */
const inspectOverlap = (): OverlapIssue[] => {
  type Rect = { left: number; top: number; right: number; bottom: number };
  type Item = { element: Element; isControl: boolean; rects: Rect[] };
  type Pair = { a: Item; b: Item; width: number; height: number };

  // Closer than this is how letters, focus rings and joined borders touch.
  const SLACK = 3;
  const CONTROL =
    'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"], [role="tab"]';
  const OUT =
    'svg, [data-qa-ignore], script, style, noscript, template, option, [aria-hidden="true"]';

  const clean = (value: string): string => value.replace(/\s+/g, " ").trim();
  const describe = (element: Element): string => {
    const tag = element.tagName.toLowerCase();
    const text = clean(
      element.getAttribute("aria-label") || (element.textContent as string)
    ).slice(0, 40);
    return `${tag}${text === "" ? "" : ` "${text}"`}`;
  };

  const styles = new Map<Element, CSSStyleDeclaration>();
  const styleOf = (element: Element): CSSStyleDeclaration => {
    const known = styles.get(element);
    if (known !== undefined) return known;
    const style = getComputedStyle(element);
    styles.set(element, style);
    return style;
  };
  const chainOf = (element: Element): Element[] => {
    const chain: Element[] = [];
    for (
      let node: Element | null = element;
      node !== null;
      node = node.parentElement
    )
      chain.push(node);
    return chain;
  };
  const isVisible = (element: Element): boolean =>
    styleOf(element).visibility !== "hidden" &&
    chainOf(element).every((node) => {
      const style = styleOf(node);
      return (
        style.display !== "none" &&
        style.opacity !== "0" &&
        style.clip !== "rect(0px, 0px, 0px, 0px)" &&
        style.clipPath !== "inset(50%)"
      );
    });

  const cut = (a: Rect, b: Rect): Rect => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  });
  const isDrawn = (rect: Rect): boolean =>
    rect.right - rect.left > 1 && rect.bottom - rect.top > 1;
  /** What a scroller or a cut box leaves of `rect`: the rest is not drawn. */
  const clipped = (element: Element, rect: Rect): Rect => {
    let shown = rect;
    for (const node of chainOf(element)) {
      const { overflowX, overflowY } = styleOf(node);
      const box = node.getBoundingClientRect();
      if (overflowX !== "visible" && overflowX !== "")
        shown = cut(shown, { ...shown, left: box.left, right: box.right });
      if (overflowY !== "visible" && overflowY !== "")
        shown = cut(shown, { ...shown, top: box.top, bottom: box.bottom });
    }
    return shown;
  };

  const dialogs = Array.from(
    document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"], dialog[open]'
    )
  ).filter((dialog) => isVisible(dialog));
  const view = dialogs.at(-1) ?? document.body;

  const items: Item[] = [];
  for (const element of Array.from(view.querySelectorAll("*"))) {
    if (element.closest(OUT) !== null || !isVisible(element)) continue;
    const isControl = element.matches(CONTROL);
    const rects: Rect[] = [];
    if (isControl) {
      rects.push(element.getBoundingClientRect());
    } else {
      for (const node of Array.from(element.childNodes)) {
        if (node.nodeType !== Node.TEXT_NODE) continue;
        if (clean(node.textContent as string) === "") continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const line of Array.from(range.getClientRects())) {
          // The letters, not the line's room above and below them.
          const room = (line.bottom - line.top) * 0.2;
          rects.push({
            left: line.left,
            right: line.right,
            top: line.top + room,
            bottom: line.bottom - room,
          });
        }
      }
    }
    const shown = rects.map((rect) => clipped(element, rect)).filter(isDrawn);
    if (shown.length > 0) items.push({ element, isControl, rects: shown });
  }

  const isClear = (colour: string): boolean =>
    colour === "" ||
    colour === "transparent" ||
    /^rgba\(.*,\s*0\)$/u.test(colour);
  /** Whether the whole of its ground is drawn by a box under its content (a form's sticky foot). */
  const hasGroundUnder = (element: Element): boolean => {
    const under = getComputedStyle(element, "::before");
    return (
      under.content === '""' &&
      under.position === "absolute" &&
      [under.top, under.right, under.bottom, under.left].every(
        (side) => parseFloat(side) === 0
      ) &&
      !isClear(under.backgroundColor)
    );
  };
  /** How `element` lies on what it shares with the other: in the flow, placed, or placed on a ground. */
  const layerOf = (
    element: Element,
    shared: Element
  ): "flow" | "placed" | "ground" => {
    let hasGround = false;
    let isPlaced = false;
    for (const node of chainOf(element)) {
      if (node === shared) break;
      const style = styleOf(node);
      if (
        !isClear(style.backgroundColor) ||
        !["", "none"].includes(style.backgroundImage) ||
        hasGroundUnder(node)
      )
        hasGround = true;
      if (["absolute", "fixed", "sticky"].includes(style.position))
        isPlaced = true;
      if (isPlaced && hasGround) return "ground";
    }
    return isPlaced ? "placed" : "flow";
  };
  const isMeant = (a: Item, b: Item): boolean => {
    const above = new Set(chainOf(a.element));
    const shared = chainOf(b.element).find((node) =>
      above.has(node)
    ) as Element;
    const layers = [
      layerOf(a.element, shared),
      layerOf(b.element, shared),
    ] as const;
    if (layers.includes("ground")) return true;
    // An icon, a unit or a "clear" button placed over a field.
    return layers.includes("placed") && (a.isControl || b.isControl);
  };

  const flat = items
    .flatMap((item) => item.rects.map((rect) => ({ item, rect })))
    .sort((a, b) => a.rect.top - b.rect.top);
  const pairs: Pair[] = [];
  const seen = new Set<string>();
  const ids = new Map(items.map((item, index) => [item, index]));
  flat.forEach(({ item: a, rect }, index) => {
    for (let next = index + 1; next < flat.length; next += 1) {
      const { item: b, rect: other } = flat[next] as (typeof flat)[number];
      if (other.top >= rect.bottom - SLACK) break;
      const both = cut(rect, other);
      const width = both.right - both.left;
      const height = both.bottom - both.top;
      if (width < SLACK || height < SLACK) continue;
      if (a.element.contains(b.element) || b.element.contains(a.element))
        continue;
      const key = `${String(ids.get(a))}|${String(ids.get(b))}`;
      if (seen.has(key) || isMeant(a, b)) continue;
      seen.add(key);
      pairs.push({ a, b, width, height });
    }
  });
  if (pairs.length === 0) return [];
  pairs.sort((a, b) => b.width * b.height - a.width * a.height);
  const worst = pairs[0] as Pair;
  return [
    {
      rule: "layout.overlap",
      target: pairs
        .slice(0, 3)
        .map(({ a, b }) => `${describe(a.element)} ↔ ${describe(b.element)}`)
        .join(" | "),
      detail: `${String(pairs.length)} çift; en büyüğü ${String(Math.round(worst.width))}x${String(Math.round(worst.height))}px`,
    },
  ];
};

export type { OverlapIssue };
export default inspectOverlap;
