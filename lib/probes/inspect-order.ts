// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.
//
// The order rules of TASARIM.md section 6: everything sits in a container, blocks never touch,
// and every page fills the content pane alike (read here as the edges the tour compares between
// screens). Inside a card, content keeps the card's padding and a heading is a card title (3.6).

/** What the order rules need to know about the product's markup. */
type OrderOptions = {
  /** The content pane: the shell's area that holds the page. */
  content: string;
  /** Things inside these are the shell's (menu, header). */
  shell: string;
  /** The vertical rhythm between blocks: a CSS length the page resolves ("var(--hd-space-4)"). */
  rhythm: string;
  /** Labels of a read-only value that names another record ("Müşteri", "Plaka"). */
  references: string[];
  /**
   * A card's inner padding: a CSS `padding` value the page resolves; its top is the
   * least room above and below, its left the least room beside ("var(--app-card-padding)").
   */
  cardPadding: string;
  /** The largest heading a card may hold, a CSS length ("var(--hd-type-title-4-size)"). */
  cardHeading: string;
  /** The corner that makes a frame a card, a CSS length ("var(--hd-radius-md)"). */
  cardRadius: string;
  /** A tab's panel that stands in the page's list's place (app-kit's `ListPage` `panel`). */
  listPanel: string;
};

/** An order problem the probe saw. */
type OrderIssue = {
  /**
   * "layout.bare-content", "layout.touching-blocks", "layout.single-tab",
   * "layout.clipped-placeholder", "layout.card-padding", "layout.card-heading",
   * "layout.card-actions", "layout.row-actions", "layout.panel-primary"
   * or "tabs.selected-hidden".
   */
  rule: string;
  target: string;
  detail: string;
};

/** The page's left and right edges in the content pane and its title's size, in CSS pixels. */
type ContentEdges = { left: number; right: number; title?: number };

type OrderInspection = {
  issues: OrderIssue[];
  /** Null while a dialog is open or the screen has no content pane. */
  edges: ContentEdges | null;
  /** 3.19.5: the pointer is over the pane: a hover fill was read as a frame of the page's own. */
  isPointed?: true;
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
        style.opacity === "0" ||
        node.matches("details:not([open]) > :not(summary)")
      )
        return false;
      // What a box of one pixel clips (a chart's table for a screen reader) has a size of its own
      // but is drawn nowhere.
      if (/hidden|clip/u.test(style.overflowX)) {
        const box = node.getBoundingClientRect();
        if (box.width <= 1 && box.height <= 1) return false;
      }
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
    // The strip of open tabs and the bottom bar are the frame's: they stand right on the pane.
    'svg, [data-qa-ignore], [role="dialog"], [role="alertdialog"], dialog, [role="menu"], [role="listbox"], [role="tooltip"], .hd-tab-strip, .hd-status-bar';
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

  /**
   * The table a block is or holds, by the box its reader sees: a table wider than its card scrolls
   * sideways inside one of its parents, and that parent's edges are the table's edges on screen.
   */
  const tableBox = (block: Element): DOMRect | null => {
    const table = block.matches("table") ? block : block.querySelector("table");
    if (table === null) return null;
    let node: Element = table;
    while (node !== block) {
      node = node.parentElement as Element;
      if (/auto|scroll/u.test(getComputedStyle(node).overflowX))
        return node.getBoundingClientRect();
    }
    return table.getBoundingClientRect();
  };

  /**
   * A table's own strip (the chosen rows' actions): right on the table, as wide, on a ground of its
   * own with a rule below. It joins the table on purpose and its content keeps the cells' inset.
   */
  const isTableStrip = (element: Element): boolean => {
    let below = element.nextElementSibling;
    while (below !== null && !isShown(below)) below = below.nextElementSibling;
    if (below === null || !paints(element)) return false;
    const table = tableBox(below);
    if (table === null) return false;
    const style = getComputedStyle(element);
    const strip = element.getBoundingClientRect();
    return (
      parseFloat(style.getPropertyValue("border-bottom-width")) >= 1 &&
      Math.abs(strip.bottom - table.top) <= 1 &&
      Math.abs(strip.left - table.left) <= 1 &&
      Math.abs(strip.right - table.right) <= 1
    );
  };

  /**
   * A table's own last line (how many of the rows are shown, "Daha fazla göster"): right under the
   * table, as wide, set apart by its rule. It keeps a line's height, as a row does.
   */
  const isTableFoot = (above: Element, below: Element): boolean => {
    const rows = tableBox(above);
    if (rows === null) return false;
    const foot = below.getBoundingClientRect();
    return (
      parseFloat(
        getComputedStyle(below).getPropertyValue("border-top-width")
      ) >= 1 &&
      Math.abs(foot.top - rows.bottom) <= 1 &&
      Math.abs(foot.left - rows.left) <= 1 &&
      Math.abs(foot.right - rows.right) <= 1
    );
  };

  // 1. Bare content: visible text or a control painted by the pane's ground. The page's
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

  // 2. Touching blocks: a card, table, toolbar, totals block or tab list right above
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

  /** A box of `display: contents` is none: what it holds stands among its siblings. */
  const isBoxless = (element: Element): boolean =>
    getComputedStyle(element).display === "contents";
  const drawnChildren = (element: Element): readonly Element[] =>
    Array.from(element.children).flatMap((child) =>
      isBoxless(child) ? drawnChildren(child) : [child]
    );
  const drawnParent = (element: Element): Element => {
    const parent = element.parentElement as Element;
    return isBoxless(parent) ? drawnParent(parent) : parent;
  };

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
    for (const child of drawnChildren(element)) {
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
    if (
      ink === null ||
      !/auto|scroll|hidden|clip/u.test(getComputedStyle(element).overflowY)
    )
      return ink;
    // A scroller draws nothing outside itself: what it scrolled away is not above its top.
    const { top, bottom } = element.getBoundingClientRect();
    return {
      ...ink,
      top: Math.max(ink.top, top),
      bottom: Math.min(ink.bottom, bottom),
    };
  };

  // A calendar draws its lines close under each other: they are one chart (3.13). ui's `Calendar`
  // is a group that holds the instructions it is described by, and its rows are groups in it.
  const charts = Array.from(
    pane.querySelectorAll('[role="group"][aria-describedby]')
  ).filter(
    (group) =>
      group.querySelector('[role="group"]') !== null &&
      document.getElementById(group.getAttribute("aria-describedby") as string)
        ?.parentElement === group
  );
  const isChartLines = (parent: Element): boolean =>
    charts.some((chart) => chart.contains(parent));
  const parents = new Set(
    inside.map(drawnParent).filter(
      (parent) =>
        // A list's items (calendar entries, choices) are one block, not blocks of the page.
        !parent.matches('ul, ol, [role="list"]') &&
        !isChartLines(parent) &&
        parent.closest(
          'table, [role="table"], [role="grid"], [role="tablist"], dl'
        ) === null
    )
  );
  for (const parent of parents) {
    const children = drawnChildren(parent).filter(
      (child) =>
        isShown(child) && child.closest(OUT) === null && containsBlock(child)
    );
    for (let index = 1; index < children.length; index += 1) {
      const above = children[index - 1] as Element;
      const below = children[index] as Element;
      // Two controls stacked (a list of choices) are not blocks of the page.
      if (isControlOnly(above) && isControlOnly(below)) continue;
      if (isTableStrip(above) || isTableFoot(above, below)) continue;
      // Overlapping boxes are no blocks stacked with a gap: one placed over the other, or a band
      // stuck over what it scrolls over (a card's sticky save bar), where the gap is the scroll
      // position's, not the layout's.
      if (
        below.getBoundingClientRect().top <
        above.getBoundingClientRect().bottom - 0.5
      )
        continue;
      // Both hold a block, so both have ink.
      const a = inkOf(above) as Box;
      const b = inkOf(below) as Box;
      const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      if (overlap <= 0) continue;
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

  // The chosen tab stands whole in the part of its strip that is seen (3.12): a strip that
  // scrolls opens on it. A strip of links (`StatusTabs`) marks it with `aria-current`.
  for (const tab of Array.from(
    pane.querySelectorAll(
      '[role="tablist"] [aria-selected="true"], nav [aria-current="page"]'
    )
  ).filter(isShown)) {
    const box = tab.getBoundingClientRect();
    let [left, right] = [-Infinity, Infinity];
    for (
      let node = tab.parentElement as Element;
      node !== pane;
      node = node.parentElement as Element
    ) {
      if (!/auto|scroll|hidden|clip/u.test(getComputedStyle(node).overflowX))
        continue;
      const frame = node.getBoundingClientRect();
      left = Math.max(left, frame.left);
      right = Math.min(right, frame.right);
    }
    const hidden = Math.max(left - box.left, box.right - right);
    if (hidden > 1) {
      issues.push({
        rule: "tabs.selected-hidden",
        target: describe(tab),
        detail: `${Math.round(hidden)}px`,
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

  // 5. A reference as plain text: a read-only value labelled as another record (ui's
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

  // 7. Inside a card: text and controls keep the card's padding from its frame (TASARIM
  // §6: 20–24 px, so the least of the token's two values), and a card's heading is a card title
  // (18 px), not a page-sized one (3.6). A card is a block with a line all round and the card's
  // corner (a kanban lane, a tinted block, is not). A framed thing inside it (an alert, a field, a
  // badge) keeps its own room: its text is measured by it, its frame by the card. A band across
  // the whole card (a sticky footer, the list's count line under its table) keeps its own height:
  // what is in it is measured beside, not above and below.
  const probe = document.createElement("div");
  probe.style.cssText = `position:absolute;visibility:hidden;padding:${options.cardPadding};font-size:${options.cardHeading};border-radius:${options.cardRadius}`;
  pane.append(probe);
  const probed = getComputedStyle(probe);
  const pad = Math.min(
    parseFloat(probed.paddingTop) || 0,
    parseFloat(probed.paddingLeft) || 0
  );
  // A size the page cannot resolve is NaN: no heading is larger than it.
  const headingMax = parseFloat(probed.fontSize);
  const cardCorner = parseFloat(probed.borderTopLeftRadius) || 0;
  probe.remove();
  // Asked of frames that are not controls, outside tables.
  const isCard = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const lined = (["top", "right", "bottom", "left"] as const).every(
      (side) =>
        parseFloat(style.getPropertyValue(`border-${side}-width`)) >= 1 &&
        style.getPropertyValue(`border-${side}-style`) !== "none" &&
        !isClear(style.getPropertyValue(`border-${side}-color`))
    );
    return (
      lined &&
      !style.display.startsWith("inline") &&
      cardCorner > 0 &&
      (parseFloat(style.borderTopLeftRadius) || 0) >= cardCorner - 0.5
    );
  };
  /** The nearest frame around `element` inside the pane: a card, another frame, or none. */
  const frameOf = (element: Element): Element | null => {
    for (
      let node = element.parentElement;
      node !== null && node !== pane && pane.contains(node);
      node = node.parentElement
    ) {
      if (!isControl(node) && hasFrame(node)) return node;
    }
    return null;
  };
  const px = (style: CSSStyleDeclaration, name: string): number =>
    parseFloat(style.getPropertyValue(name)) || 0;
  const innerOf = (card: Element): Box => {
    const frame = card.getBoundingClientRect();
    const edge = getComputedStyle(card);
    return {
      left: frame.left + px(edge, "border-left-width"),
      right: frame.right - px(edge, "border-right-width"),
      top: frame.top + px(edge, "border-top-width"),
      bottom: frame.bottom - px(edge, "border-bottom-width"),
    };
  };
  /** A block across the card's whole width, set apart by a line or its own ground. */
  const isBand = (element: Element, inner: Box): boolean => {
    const rect = element.getBoundingClientRect();
    if (rect.left > inner.left + 0.5 || rect.right < inner.right - 0.5)
      return false;
    const isLined = (style: CSSStyleDeclaration): boolean =>
      ["top", "bottom"].some(
        (side) =>
          parseFloat(style.getPropertyValue(`border-${side}-width`)) >= 1 &&
          style.getPropertyValue(`border-${side}-style`) !== "none"
      );
    if (isLined(getComputedStyle(element)) || hasFrame(element)) return true;
    // The band's ground may be drawn by a box of its own under its content (a form's sticky foot).
    const under = getComputedStyle(element, "::before");
    return (
      under.content === '""' && under.position === "absolute" && isLined(under)
    );
  };
  const tight: {
    item: Element;
    room: number;
    least: number;
    side: string;
  }[] = [];
  const tall: { item: Element; size: number }[] = [];
  for (const item of inside) {
    if (item.closest(`${ATOMIC}, [role="tab"]`) !== null) continue;
    const isText = ownText(item) !== "";
    const isFramed = !isControl(item) && hasFrame(item) && !isCard(item);
    if (!isText && !isControl(item) && !isFramed) continue;
    if (
      !isControl(item) &&
      (item.parentElement as Element).closest(CONTROL) !== null
    )
      continue;
    let card = frameOf(item);
    // What stands in a framed band (a sticky footer) belongs to the card around the band.
    if (card !== null && !isCard(card)) {
      const outer = frameOf(card);
      if (outer !== null && isCard(outer) && isBand(card, innerOf(outer)))
        card = outer;
    }
    if (card === null || !isCard(card)) continue;
    const inner = innerOf(card);
    // A band itself is the card's own structure.
    if (isFramed && isBand(item, inner)) continue;
    let banded = false;
    let scrolled = false;
    let isInStrip = false;
    // The band may be the text's own box (a table card's footer line, 3.6.1).
    for (
      let node: Element | null = item;
      node !== null && node !== card;
      node = node.parentElement
    ) {
      if (isBand(node, inner)) banded = true;
      if (isTableStrip(node)) isInStrip = true;
      // In a box that scrolls (a board's lanes sideways): cut by it, not placed by the card.
      const flow = getComputedStyle(node);
      if (
        (/auto|scroll|hidden/u.test(flow.overflowX) &&
          node.scrollWidth > node.clientWidth + 1) ||
        (/auto|scroll|hidden/u.test(flow.overflowY) &&
          node.scrollHeight > node.clientHeight + 1)
      )
        scrolled = true;
    }
    if (scrolled || isInStrip) continue;
    // Text that sits in its own padded box is measured at its content, a control or a frame at
    // its outer edge.
    const rect = item.getBoundingClientRect();
    const own = getComputedStyle(item);
    const inset = isText && !isControl(item) && !isFramed;
    const box = {
      left: rect.left + (inset ? px(own, "padding-left") : 0),
      right: rect.right - (inset ? px(own, "padding-right") : 0),
      top: rect.top + (inset ? px(own, "padding-top") : 0),
      bottom: rect.bottom - (inset ? px(own, "padding-bottom") : 0),
    };
    // Scrolled out of the card: not drawn where it is measured.
    if (
      box.left < inner.left - 0.5 ||
      box.right > inner.right + 0.5 ||
      box.top < inner.top - 0.5 ||
      box.bottom > inner.bottom + 0.5
    )
      continue;
    const sides = [
      [box.left - inner.left, pad, "sol"],
      [inner.right - box.right, pad, "sağ"],
      ...(banded
        ? []
        : ([
            [box.top - inner.top, pad, "üst"],
            [inner.bottom - box.bottom, pad, "alt"],
          ] as const)),
    ] as const;
    const short = sides
      .filter(([room, least]) => room < least - 0.5)
      .sort((a, b) => a[0] - a[1] - (b[0] - b[1]))[0];
    if (short !== undefined)
      tight.push({ item, room: short[0], least: short[1], side: short[2] });
  }
  if (tight.length > 0) {
    const worst = tight.reduce((a, b) =>
      a.room - a.least <= b.room - b.least ? a : b
    );
    issues.push({
      rule: "layout.card-padding",
      target: tight
        .slice(0, 3)
        .map(({ item }) => describe(item))
        .join(" | "),
      detail: `${tight.length} öğe; en yakını ${worst.side} ${Math.round(Math.max(0, worst.room))}px < ${Math.round(worst.least)}px`,
    });
  }
  for (const heading of inside.filter(
    (element) =>
      element.matches('h2, h3, h4, h5, h6, [role="heading"]') &&
      element.getAttribute("aria-level") !== "1"
  )) {
    const card = frameOf(heading);
    if (card === null || !isCard(card)) continue;
    const size = parseFloat(getComputedStyle(heading).fontSize);
    if (size > headingMax + 0.5) tall.push({ item: heading, size });
  }
  // Cards side by side in one row, as tall as each other (a grid of options): their
  // action rows (a last block of controls only) line up at the foot, not where each card's text
  // ends (3.7).
  const rows = new Map<string, { card: Element; foot: number }[]>();
  for (const card of inside.filter(isCard)) {
    const last = Array.from(card.children).filter(isShown).at(-1);
    if (last === undefined || !isControlOnly(last)) continue;
    const frame = card.getBoundingClientRect();
    const key = `${Math.round(frame.top)}:${Math.round(frame.bottom)}`;
    rows.set(key, [
      ...(rows.get(key) ?? []),
      { card, foot: last.getBoundingClientRect().bottom },
    ]);
  }
  for (const row of rows.values()) {
    const feet = row.map(({ foot }) => foot);
    if (row.length < 2 || Math.max(...feet) - Math.min(...feet) <= 1) continue;
    issues.push({
      rule: "layout.card-actions",
      target: row.map(({ card }) => describe(card)).join(" | "),
      detail: `${Math.round(Math.max(...feet) - Math.min(...feet))}px`,
    });
  }
  if (tall.length > 0) {
    issues.push({
      rule: "layout.card-heading",
      target: tall
        .slice(0, 3)
        .map(({ item }) => describe(item))
        .join(" | "),
      detail: `${Math.round(Math.max(...tall.map(({ size }) => size)))}px > ${Math.round(headingMax)}px`,
    });
  }

  // 6. Row actions (3.12): the last column that has no visible name and holds only buttons
  // leans to the table's right edge, with no room left beyond its last button.
  for (const table of inside.filter((element) => element.matches("table"))) {
    const name = table.querySelector("thead tr:last-child > :last-child");
    if (
      name === null ||
      [name, ...Array.from(name.querySelectorAll("*"))].some(
        (element) => ownText(element) !== "" && isShown(element)
      )
    )
      continue;
    const rooms = Array.from(
      table.querySelectorAll("tbody > tr > td:last-child")
    )
      .filter((cell) => isShown(cell) && isControlOnly(cell))
      .flatMap((cell) => {
        const actions = Array.from(
          cell.querySelectorAll("button, a[href]")
        ).filter(isShown);
        if (actions.length === 0) return [];
        const edge =
          cell.getBoundingClientRect().right -
          px(getComputedStyle(cell), "padding-right");
        return [
          edge -
            Math.max(
              ...actions.map((action) => action.getBoundingClientRect().right)
            ),
        ];
      });
    const room = Math.max(0, ...rooms);
    if (room > 8) {
      issues.push({
        rule: "layout.row-actions",
        target: describe(table),
        detail: `${Math.round(room)}px`,
      });
    }
  }

  // 7. A small list in a page's tab (3.12): its "Yeni …" stands where every page has it, not in
  // the list's card. A panel of several lists or of rules keeps each button beside its own, and what
  // stands beside the list in an aside (a sale's customer, "Yeni müşteri") adds nothing to it.
  for (const panel of inside.filter((element) =>
    element.matches(options.listPanel)
  )) {
    const buttons = Array.from(panel.querySelectorAll("button")).filter(
      isShown
    );
    if (
      panel.querySelectorAll("table").length !== 1 ||
      buttons.some((button) => clean(button.textContent as string) === "Kaydet")
    )
      continue;
    const add = buttons.find(
      (button) =>
        button.closest("table") === null &&
        button.closest('aside, [role="complementary"]') === null &&
        /^Yeni |\sekle$/u.test(clean(button.textContent as string))
    );
    if (add !== undefined) {
      issues.push({
        rule: "layout.panel-primary",
        target: describe(add),
        detail: describe(panel.querySelector("table") as Element),
      });
    }
  }

  // 8. The page's edges: down the pane's single-child wrappers to the page's stack; a card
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
  const title = inside.find((element) =>
    element.matches('h1, [role="heading"][aria-level="1"]')
  );
  return {
    issues,
    edges: {
      left: Math.round(Math.min(...rects.map((rect) => rect.left))),
      right: Math.round(Math.max(...rects.map((rect) => rect.right))),
      ...(title === undefined
        ? {}
        : { title: parseFloat(getComputedStyle(title).fontSize) }),
    },
    ...(pane.matches(":hover") ? { isPointed: true as const } : {}),
  };
};

export type { ContentEdges, OrderInspection, OrderIssue, OrderOptions };
export default inspectOrder;
