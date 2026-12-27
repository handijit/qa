// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports nothing.

/** What the probe needs to know about the product's markup. */
type LookOptions = {
  /** The content pane. */
  content: string;
};

/** What a person sees wrong at a glance: a pane that slides sideways, faint text, a crooked column. */
type LookIssue = {
  rule: "overflow.content" | "contrast.text" | "layout.cell-alignment";
  /** The element, or the first of them. */
  target: string;
  /** Numbers that explain it. */
  detail: string;
};

/**
 * Three looks at one screen (3.24), an open dialog alone when there is one:
 * - the content pane, what holds it or a dialog's body slides sideways; a table's own frame may;
 * - a text is too faint for its ground: under 4.5:1, a large one under 3:1 (WCAG 1.4.3). A disabled
 *   control is free, and a ground that is a picture or not a plain colour is not judged;
 * - a column's title and its values share no edge: neither left, right nor middle.
 */
const inspectLook = ({ content }: LookOptions): LookIssue[] => {
  type Edges = { left: number; right: number };
  type Colour = readonly [number, number, number, number];

  /** How far apart two edges that should be one may stand. */
  const CROOKED = 6;
  const OUT =
    'svg, [data-qa-ignore], script, style, noscript, template, option, [aria-hidden="true"]';
  const DISABLED = ':disabled, [aria-disabled="true"], [inert]';

  const issues: LookIssue[] = [];
  const clean = (value: string): string => value.replace(/\s+/g, " ").trim();
  const describe = (element: Element): string => {
    const text = clean(
      element.getAttribute("aria-label") || (element.textContent as string)
    ).slice(0, 40);
    return `${element.tagName.toLowerCase()}${text === "" ? "" : ` "${text}"`}`;
  };
  const styles = new Map<Element, CSSStyleDeclaration>();
  const styleOf = (element: Element): CSSStyleDeclaration => {
    const known = styles.get(element) ?? getComputedStyle(element);
    styles.set(element, known);
    return known;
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
  const isShown = (element: Element): boolean => {
    const { width, height } = element.getBoundingClientRect();
    return (
      width > 1 &&
      height > 1 &&
      styleOf(element).visibility !== "hidden" &&
      // What a closed `<details>` holds keeps its box and its style, and is not drawn.
      (typeof element.checkVisibility !== "function" ||
        element.checkVisibility()) &&
      chainOf(element).every((node) => {
        const style = styleOf(node);
        return (
          style.display !== "none" &&
          style.opacity !== "0" &&
          style.clip !== "rect(0px, 0px, 0px, 0px)" &&
          style.clipPath !== "inset(50%)"
        );
      })
    );
  };
  const textsOf = (element: Element): Text[] =>
    Array.from(element.childNodes).filter(
      (node): node is Text =>
        node.nodeType === Node.TEXT_NODE &&
        clean(node.textContent as string) !== ""
    );

  const dialog = Array.from(
    document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"], dialog[open]'
    )
  )
    .filter(isShown)
    .at(-1);
  const view = dialog ?? document.body;

  // 1. A pane that slides sideways.
  const panes =
    dialog === undefined
      ? Array.from(document.querySelectorAll(content))
          .filter(isShown)
          .flatMap(chainOf)
          .filter((node) => node !== document.documentElement)
      : [dialog, ...Array.from(dialog.querySelectorAll("*"))].filter(
          (node) =>
            /auto|scroll/u.test(styleOf(node).overflowY) &&
            // The frame of a table, a grid or a row of tabs slides on purpose.
            node.querySelector(
              ':scope > table, :scope > [role="grid"], :scope > [role="tablist"]'
            ) === null &&
            !node.matches('textarea, table, [role="grid"], [role="tablist"]')
        );
  for (const pane of panes) {
    const excess = pane.scrollWidth - pane.clientWidth;
    if (excess <= 1 || pane.clientWidth === 0) continue;
    const edge = pane.getBoundingClientRect().left + pane.clientWidth;
    let culprit = pane;
    let reach = edge + 1;
    for (const element of Array.from(pane.querySelectorAll("*"))) {
      const { right, width } = element.getBoundingClientRect();
      // Of equals the deepest one: document order puts it last.
      if (width === 0 || right < reach || right <= edge + 1) continue;
      const above = chainOf(element.parentElement as Element);
      const isHeld = above
        .slice(0, above.indexOf(pane))
        .some((node) => !["", "visible"].includes(styleOf(node).overflowX));
      if (isHeld) continue;
      culprit = element;
      reach = right;
    }
    issues.push({
      rule: "overflow.content",
      target: describe(culprit),
      detail: `${String(pane.scrollWidth)}px / ${String(pane.clientWidth)}px`,
    });
    break;
  }

  // 2. Text too faint for its ground.
  const colourOf = (value: string): Colour | null => {
    const numbers = (value.match(/-?[\d.]+(?:e-?\d+)?%?/gu) ?? []).map(
      (part) =>
        part.endsWith("%") ? Number(part.slice(0, -1)) / 100 : Number(part)
    );
    const [r, g, b, a = 1] = numbers as [number, number, number, number?];
    if (/^rgba?\(/u.test(value)) return [r, g, b, a];
    // What `color-mix` in srgb computes to.
    if (/^color\(srgb /u.test(value)) return [r * 255, g * 255, b * 255, a];
    return value === "transparent" ? [0, 0, 0, 0] : null;
  };
  const over = (top: Colour, ground: Colour): Colour => {
    const mix = (index: 0 | 1 | 2): number =>
      top[index] * top[3] + ground[index] * (1 - top[3]);
    return [mix(0), mix(1), mix(2), 1];
  };
  const lightOf = (colour: Colour): number => {
    const [r, g, b] = colour.slice(0, 3).map((channel) => {
      const share = channel / 255;
      return share <= 0.04045
        ? share / 12.92
        : ((share + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  /** The text's colour and its ground as they are drawn; null when the ground is no plain colour. */
  const drawnOf = (
    element: Element
  ): { ink: Colour; ground: Colour } | null => {
    const layers: Colour[] = [];
    let opacity = 1;
    for (const node of chainOf(element)) {
      const style = styleOf(node);
      if (!["", "none"].includes(style.backgroundImage)) return null;
      const colour = colourOf(style.backgroundColor || "transparent");
      if (colour === null) return null;
      opacity *= Number(style.opacity || 1);
      layers.unshift(colour);
      if (colour[3] >= 1) break;
    }
    const [base, ...rest] = layers as [Colour, ...Colour[]];
    const ink = colourOf(styleOf(element).color);
    if (base[3] < 1 || ink === null) return null;
    const ground = rest.reduce((below, layer) => over(layer, below), base);
    return {
      ink: over([ink[0], ink[1], ink[2], ink[3] * opacity], ground),
      ground,
    };
  };
  const faint = new Map<
    string,
    { elements: Element[]; ratio: number; needed: number }
  >();
  for (const element of Array.from(view.querySelectorAll("*"))) {
    if (
      textsOf(element).length === 0 ||
      element.closest(OUT) !== null ||
      element.closest(DISABLED) !== null ||
      (element.closest("label")?.control?.matches(DISABLED) ?? false) ||
      !isShown(element)
    )
      continue;
    const drawn = drawnOf(element);
    if (drawn === null) continue;
    const [ink, ground] = [lightOf(drawn.ink), lightOf(drawn.ground)];
    const ratio =
      (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
    const { fontSize, fontWeight } = styleOf(element);
    const size = Number.parseFloat(fontSize);
    const isLarge = size >= 24 || (size >= 18.66 && Number(fontWeight) >= 700);
    const needed = isLarge ? 3 : 4.5;
    // A rounding's worth of room.
    if (ratio >= needed - 0.05) continue;
    const key = [drawn.ink, drawn.ground]
      .map((colour) => colour.map(Math.round).join(" "))
      .join("|");
    const known = faint.get(key) ?? { elements: [], ratio, needed };
    known.elements.push(element);
    faint.set(key, known);
  }
  const say = (value: number): string => value.toFixed(1).replace(".", ",");
  for (const { elements, ratio, needed } of faint.values())
    issues.push({
      rule: "contrast.text",
      target: elements.slice(0, 3).map(describe).join(" | "),
      detail: `${say(ratio)}:1, en az ${say(needed)}:1; ${String(elements.length)} yerde`,
    });

  // 3. A column whose title and values share no edge.
  const edgesOf = (boxes: readonly DOMRect[]): Edges | null => {
    const drawn = boxes.filter(({ width }) => width > 0);
    return drawn.length === 0
      ? null
      : {
          left: Math.min(...drawn.map(({ left }) => left)),
          right: Math.max(...drawn.map(({ right }) => right)),
        };
  };
  const isPainted = (node: Element): boolean =>
    (colourOf(getComputedStyle(node).backgroundColor || "transparent")?.[3] ??
      1) > 0;
  /**
   * A cell's letters alone, all that is drawn in it (a sort arrow), and each painted frame on its own (a badge in an
   * editable cell, whose button reaches past it without being seen).
   */
  const readingsOf = (cell: Element): Edges[] => {
    const inside = [cell, ...Array.from(cell.querySelectorAll("*"))].filter(
      isShown
    );
    const letters = inside.flatMap(textsOf).flatMap((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      return Array.from(range.getClientRects());
    });
    if (letters.length === 0) return [];
    const framed = inside.filter(
      (node) =>
        node !== cell && node.matches("svg, img, button, input, span, a")
    );
    const boxOf = (node: Element): DOMRect => node.getBoundingClientRect();
    return [
      letters,
      [...letters, ...framed.map(boxOf)],
      ...framed.filter(isPainted).map((node) => [boxOf(node)]),
    ]
      .map(edgesOf)
      .filter((edges) => edges !== null);
  };
  const isStraight = (a: Edges, b: Edges): boolean =>
    Math.min(
      Math.abs(a.left - b.left),
      Math.abs(a.right - b.right),
      Math.abs(a.left + a.right - b.left - b.right) / 2
    ) <= CROOKED;
  for (const table of Array.from(view.querySelectorAll("table"))) {
    const head = table.tHead?.rows.item(table.tHead.rows.length - 1);
    if (!isShown(table) || head === null || head === undefined) continue;
    const rows = Array.from(table.tBodies)
      .flatMap((body) => Array.from(body.rows))
      .filter((row) => row.cells.length === head.cells.length);
    const crooked = Array.from(head.cells).filter((title, index) => {
      const titles = readingsOf(title);
      const values = rows
        .map((row) => readingsOf(row.cells[index] as Element))
        .find((readings) => readings.length > 0);
      return (
        titles.length > 0 &&
        values !== undefined &&
        !titles.some((a) => values.some((b) => isStraight(a, b)))
      );
    });
    if (crooked.length > 0)
      issues.push({
        rule: "layout.cell-alignment",
        target: crooked
          .map((title) => `"${clean(title.textContent as string)}"`)
          .join(", "),
        detail: `${String(crooked.length)} sütun`,
      });
  }
  return issues;
};

export type { LookIssue, LookOptions };
export default inspectLook;
