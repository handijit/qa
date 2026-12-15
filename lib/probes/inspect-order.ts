// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.
//
// The owner's order rules (TASARIM.md section 6, 15 Dec 2026): everything sits in a container
// (R2), blocks never touch (R3), and every page fills the content pane alike (R1, read here as
// the edges the tour compares between screens).

/** What the order rules need to know about the product's markup. */
type OrderOptions = {
  /** The content pane: the shell's area that holds the page. */
  content: string;
  /** Things inside these are the shell's (menu, header). */
  shell: string;
  /** The vertical rhythm between blocks: a CSS length the page resolves ("var(--hd-space-4)"). */
  rhythm: string;
  /** Labels of a read-only value that names another record ("Müşteri", "Plaka"): R5. */
  references: string[];
};

/** An order problem the probe saw. */
type OrderIssue = {
  /**
   * "layout.bare-content", "layout.touching-blocks", "layout.single-tab" or
   * "layout.clipped-placeholder".
   */
  rule: string;
  target: string;
  detail: string;
};

/** The page's left and right edges in the content pane, in CSS pixels. */
type ContentEdges = { left: number; right: number };

type OrderInspection = {
  issues: OrderIssue[];
  /** Null while a dialog is open or the screen has no content pane. */
  edges: ContentEdges | null;
};

type Box = { top: number; bottom: number; left: number; right: number };

const inspectOrder = (options: OrderOptions): OrderInspection => {
  const clean = (value: string): string => value.replace(/\s+/g, " ").trim();

  const isShown = (element: Element): boolean => {
    for (
      let node: Element | null = element;
      node !== null && node !== document.body;
      node = node.parentElement
    ) {
      const style = getComputedStyle(node);
      if (
        (node instanceof HTMLElement &&
          (node.hidden || node.getAttribute("aria-hidden") === "true")) ||
        style.display === "none" ||
        style.visibility === "hidden" ||
        style.opacity === "0"
      )
        return false;
    }
    const rect = element.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1;
  };

  const ownText = (element: Element): string =>
    clean(
      Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent)
        .join(" ")
    );

  const describe = (element: Element): string => {
    const tag = element.tagName.toLowerCase();
    const role = element.getAttribute("role");
    const testId = element.getAttribute("data-testid");
    const text = clean(
      element.getAttribute("aria-label") ||
        (element as HTMLElement).innerText ||
        element.textContent ||
        ""
    ).slice(0, 40);
    return `${tag}${role ? `[role=${role}]` : ""}${testId ? `[data-testid=${testId}]` : ""}${text ? ` "${text}"` : ""}`;
  };

  const isClear = (colour: string): boolean =>
    colour === "" ||
    colour === "transparent" ||
    /^rgba\(.*,\s*0\)$/u.test(colour);

  const paints = (element: Element): boolean => {
    const style = getComputedStyle(element);
    return (
      !isClear(style.backgroundColor) ||
      (style.backgroundImage !== "" && style.backgroundImage !== "none")
    );
  };

  /** The element that paints the background behind `element` (itself included). */
  const paintedOf = (element: Element): Element => {
    for (
      let node: Element | null = element;
      node !== null;
      node = node.parentElement
    ) {
      if (paints(node)) return node;
    }
    return document.documentElement;
  };

  const dialogs = Array.from(
    document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"], dialog[open]'
    )
  ).filter(isShown);
  const pane = Array.from(document.querySelectorAll(options.content)).find(
    (element) =>
      isShown(element) &&
      element.closest('[role="dialog"], [role="alertdialog"], dialog') === null
  );
  if (pane === undefined || dialogs.length > 0)
    return { issues: [], edges: null };

  const issues: OrderIssue[] = [];
  const ground = paintedOf(pane);
  // The rhythm in pixels as the page resolves it (a token in rem follows the root's size).
  const ruler = document.createElement("div");
  ruler.style.cssText = `position:absolute;visibility:hidden;height:${options.rhythm}`;
  pane.append(ruler);
  const rhythm = ruler.getBoundingClientRect().height;
  ruler.remove();
  const OUT =
    'svg, [data-qa-ignore], [role="dialog"], [role="alertdialog"], dialog, [role="menu"], [role="listbox"], [role="tooltip"]';
  const inside = Array.from(pane.querySelectorAll("*")).filter(
    (element) =>
      element.closest(OUT) === null &&
      element.closest(options.shell) === null &&
      isShown(element)
  );

  const CONTROL =
    'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"]';
  const ATOMIC =
    'table, [role="table"], [role="grid"], [role="tablist"], [role="toolbar"], dl';

  const hasFrame = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const sides = ["Top", "Right", "Bottom", "Left"] as const;
    const bordered = sides.every(
      (side) =>
        parseFloat(
          style.getPropertyValue(`border-${side.toLowerCase()}-width`)
        ) >= 1 &&
        style.getPropertyValue(`border-${side.toLowerCase()}-style`) !==
          "none" &&
        !isClear(style.getPropertyValue(`border-${side.toLowerCase()}-color`))
    );
    if (bordered) return true;
    if (!paints(element)) return false;
    return (
      getComputedStyle(element).backgroundColor !==
      getComputedStyle(paintedOf(element.parentElement as Element))
        .backgroundColor
    );
  };

  const isControl = (element: Element): boolean => element.matches(CONTROL);

  // 1. Bare content (R2): visible text or a control painted by the pane's ground. The page's
  // heading block (its level-1 heading, one lead line, the page's own actions) and the tab list
  // may stand there.
  const BLOCKS = `${ATOMIC}, ${CONTROL}`;
  const heads = Array.from(
    pane.querySelectorAll('h1, [role="heading"][aria-level="1"]')
  )
    .filter((heading) => isShown(heading) && paintedOf(heading) === ground)
    .map((heading) => {
      let block: Element = heading;
      for (
        let parent = block.parentElement;
        parent !== null && parent !== pane && pane.contains(parent);
        parent = block.parentElement
      ) {
        const others = Array.from(parent.querySelectorAll("*")).filter(
          (element) =>
            !block.contains(element) &&
            isShown(element) &&
            (element.matches(ATOMIC) ||
              (hasFrame(element) && !isControl(element)))
        );
        if (others.length > 0) break;
        block = parent;
      }
      return block;
    });
  const bare = inside.filter((element) => {
    const isText = ownText(element) !== "";
    if (!isText && !isControl(element)) return false;
    if (element.closest('[role="tablist"], [role="tab"]') !== null)
      return false;
    if (heads.some((head) => head.contains(element))) return false;
    // Text inside a control belongs to the control.
    if (
      isText &&
      !isControl(element) &&
      (element.parentElement as Element).closest(CONTROL) !== null
    )
      return false;
    return paintedOf(element) === ground;
  });
  if (bare.length > 0) {
    issues.push({
      rule: "layout.bare-content",
      target: bare.slice(0, 3).map(describe).join(" | "),
      detail: `${bare.length} öğe`,
    });
  }

  // 2. Touching blocks (R3): a card, table, toolbar, totals block or tab list right above
  // another, closer than the rhythm. Measured between what is drawn (the frame, else the
  // content), so a padded wrapper is not a gap of zero.
  const isBlock = (element: Element): boolean =>
    element.matches(ATOMIC) || hasFrame(element);
  const containsBlock = (element: Element): boolean =>
    isBlock(element) ||
    Array.from(element.querySelectorAll(BLOCKS)).some(
      (child) => isShown(child) && child.closest(OUT) === null
    );
  const isControlOnly = (element: Element): boolean =>
    isControl(element) ||
    (ownText(element) === "" &&
      Array.from(element.children).filter(isShown).length > 0 &&
      Array.from(element.children)
        .filter(isShown)
        .every((child) => isControlOnly(child)));

  const inkOf = (element: Element): Box | null => {
    if (isBlock(element) || isControl(element) || ownText(element) !== "") {
      const rect = element.getBoundingClientRect();
      return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      };
    }
    let ink: Box | null = null;
    for (const child of Array.from(element.children)) {
      if (!isShown(child) || child.closest(OUT) !== null) continue;
      const box = inkOf(child);
      if (box === null) continue;
      ink =
        ink === null
          ? box
          : {
              top: Math.min(ink.top, box.top),
              bottom: Math.max(ink.bottom, box.bottom),
              left: Math.min(ink.left, box.left),
              right: Math.max(ink.right, box.right),
            };
    }
    return ink;
  };

  const parents = new Set(
    inside
      .map((element) => element.parentElement as Element)
      .filter(
        (parent) =>
          // A list's items (calendar entries, choices) are one block, not blocks of the page.
          !parent.matches('ul, ol, [role="list"]') &&
          parent.closest(
            'table, [role="table"], [role="grid"], [role="tablist"], dl'
          ) === null
      )
  );
  for (const parent of parents) {
    const children = Array.from(parent.children).filter(
      (child) =>
        isShown(child) && child.closest(OUT) === null && containsBlock(child)
    );
    for (let index = 1; index < children.length; index += 1) {
      const above = children[index - 1] as Element;
      const below = children[index] as Element;
      // Two controls stacked (a list of choices) are not blocks of the page.
      if (isControlOnly(above) && isControlOnly(below)) continue;
      // Both hold a block, so both have ink.
      const a = inkOf(above) as Box;
      const b = inkOf(below) as Box;
      const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      if (overlap <= 0 || b.top < a.bottom - 0.5) continue;
      const gap = b.top - a.bottom;
      if (gap < rhythm - 0.5) {
        issues.push({
          rule: "layout.touching-blocks",
          target: `${describe(above)} ↔ ${describe(below)}`,
          detail: `${Math.round(gap)}px < ${Math.round(rhythm)}px`,
        });
      }
    }
  }

  // 3. A tab strip of one tab: nothing to choose between (TASARIM §3: 2–7 tabs).
  for (const list of inside.filter((element) =>
    element.matches('[role="tablist"]')
  )) {
    const tabs = Array.from(list.querySelectorAll('[role="tab"]')).filter(
      isShown
    );
    if (tabs.length === 1) {
      issues.push({
        rule: "layout.single-tab",
        target: describe(tabs[0] as Element),
        detail: "1 sekme",
      });
    }
  }

  // 4. A placeholder cut by its field: the hint the user reads is not whole.
  const context = document.createElement("canvas").getContext("2d");
  for (const field of inside.filter((element) =>
    element.matches("input[placeholder], textarea[placeholder]")
  )) {
    const input = field as HTMLInputElement;
    if (context === null || input.value !== "" || input.placeholder === "")
      continue;
    const style = getComputedStyle(input);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const room =
      input.clientWidth -
      (parseFloat(style.paddingLeft) || 0) -
      (parseFloat(style.paddingRight) || 0);
    const needed = context.measureText(input.placeholder).width;
    if (needed > room + 1) {
      issues.push({
        rule: "layout.clipped-placeholder",
        target: describe(input),
        detail: `${Math.round(needed)}px > ${Math.round(room)}px`,
      });
    }
  }

  // 5. A reference as plain text (R5): a read-only value labelled as another record (ui's
  // `ReadOnlyValue`) whose value is no link.
  const wanted = new Set(
    options.references.map((label) => label.toLocaleLowerCase("tr-TR"))
  );
  // The record's own page names itself in plain text (its heading holds it): "34 ABC 123" on the
  // vehicle's own page is no reference to another record (3.3.1).
  const identity = clean(
    Array.from(document.querySelectorAll("h1")).find(isShown)?.textContent ?? ""
  ).toLocaleLowerCase("tr-TR");
  for (const value of inside.filter((element) =>
    element.matches("[data-ui-read-only]")
  )) {
    const label = clean(
      value.querySelector("[data-ui-read-only-label]")?.textContent ?? ""
    )
      .replace(/\s*\*$/u, "")
      .toLocaleLowerCase("tr-TR");
    const labelText = clean(
      value.querySelector("[data-ui-read-only-label]")?.textContent ?? ""
    );
    const text = clean(String(value.textContent));
    const own = clean(text.slice(labelText.length)).toLocaleLowerCase("tr-TR");
    const isEmpty = own === "–";
    if (
      !wanted.has(label) ||
      isEmpty ||
      identity.includes(own) ||
      value.querySelector('a[href], button, [role="link"]') !== null
    )
      continue;
    issues.push({
      rule: "link.reference-text",
      target: describe(value),
      detail: label,
    });
  }

  // 6. The page's edges (R1): down the pane's single-child wrappers to the page's stack; a card
  // is a block of the page, not a wrapper.
  let blocks = Array.from(pane.children).filter(isShown);
  while (blocks.length === 1 && !hasFrame(blocks[0] as Element)) {
    const next = Array.from((blocks[0] as Element).children).filter(isShown);
    if (next.length === 0) break;
    blocks = next;
  }
  const rects = (blocks.length > 0 ? blocks : [pane]).map((element) =>
    element.getBoundingClientRect()
  );
  return {
    issues,
    edges: {
      left: Math.round(Math.min(...rects.map((rect) => rect.left))),
      right: Math.round(Math.max(...rects.map((rect) => rect.right))),
    },
  };
};

export type { ContentEdges, OrderInspection, OrderIssue, OrderOptions };
export default inspectOrder;
