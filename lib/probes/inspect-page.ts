// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.

/** What the inspection needs to know about the product's markup. */
type InspectOptions = {
  /** The main menu's items. */
  menuItems: string;
  /** The mobile bottom bar's items. */
  bottomBarItems: string;
  /** A primary button. */
  primary: string;
  /** The controls the sentinel clicks. */
  controls: string;
  /** Controls inside this are the shell's. */
  shell: string;
  /** The crumb trail, whose current step names the page. */
  crumb: string;
  /**
   * A desktop program: its shell is exactly the window and only its panes scroll, so the
   * document scrolling at all is a finding (`layout.document-scroll`).
   */
  desktop: boolean;
};

/** A layout problem the probe saw. */
type LayoutIssue = {
  /**
   * "layout.document-scroll", "overflow.page", "overflow.clipped-text",
   * "overflow.ellipsis-no-tooltip", "overflow.offscreen-control", "error.load".
   */
  rule: string;
  /** The element. */
  target: string;
  /** Numbers that explain it. */
  detail: string;
};

/** A visible text, the element it belongs to, and whether that is in the shell. */
type TextUnit = {
  text: string;
  where: string;
  inShell: boolean;
  /**
   * "money" for the whole text of an element ui marks `data-qa-kind="money"`, "label" for a
   * field's own label, "paper" for all that a printed page's preview shows, a line each.
   */
  kind?: "money" | "label" | "paper";
  /**
   * In an account's statement: a table whose "Bakiye" column says in every row whose the money is
   * ("1.200,00 TL borçlu"). There a collection is written with its sign.
   */
  isStatement?: true;
  /**
   * What is left of the money that came and went, proved by the figures beside it: "Net" is
   * "Tutar" less "Çıkan". Nobody owes it, so it may be below zero.
   */
  isNet?: true;
};

/** A clickable control, tagged `data-qa-control="<index>"`. */
type ControlInfo = {
  /** Stable across reloads of the same screen: role, label and position among equals. */
  key: string;
  /** The accessible label. */
  label: string;
  /** Inside the shell (menu, header). */
  inShell: boolean;
  /**
   * A toggle's state ("true", "false", "mixed"): a checkbox, switch or radio (native or ARIA) or
   * a pressed button. Absent for a plain control.
   */
  state?: string;
  /** A radio's: the key of its group's chosen radio, which brings the choice back. */
  restoreKey?: string;
  /** Not to be clicked (a chosen radio); listed only to restore a choice. */
  passive?: boolean;
  /** A notice's (ui `Toast`): its time runs out, so it may go away on its own. */
  inNotice?: boolean;
  /** 3.20: starts a guided tour, which goes to the page its first step shows. */
  startsTour?: boolean;
  /** 3.27.4: closes a tab of the shell's strip, which shows the tab beside it. */
  closesTab?: boolean;
  /** 3.28: a table's row has it as the rows above do, or (3.28.4) a tab of the strip as one before it; pressed there. */
  repeated?: boolean;
};

/** A labelled item, tagged with its index (`data-qa-menu`, `data-qa-tab`). */
type LabelledItem = { label: string; index: number };

/** Everything the gates read from one screen in one pass. */
type PageInspection = {
  url: string;
  heading: string;
  /** The label of the menu item marked current (`aria-current`), or "". */
  activeNav: string;
  /**
   * Every visible item marked current or chosen: `aria-current` items outside the menu too (a
   * settings section list, only while its section's heading is in view, 2.6; the crumb's current
   * step, always) and selected tabs;
   * where a click may land besides the heading.
   */
  marked: string[];
  layout: LayoutIssue[];
  texts: TextUnit[];
  menu: LabelledItem[];
  bottomBar: LabelledItem[];
  tabs: LabelledItem[];
  primaries: string[];
  controls: ControlInfo[];
  links: string[];
  hasDialog: boolean;
};

const inspectPage = (options: InspectOptions): PageInspection => {
  const root = document.documentElement;
  const viewportWidth = root.clientWidth;
  const viewportHeight = window.innerHeight;
  const hiddenCache = new Map<Element, boolean>();

  const clean = (value: string | null | undefined): string =>
    (value ?? "").replace(/\s+/g, " ").trim();

  const isHidden = (element: Element): boolean => {
    const known = hiddenCache.get(element);
    if (known !== undefined) return known;
    const style = getComputedStyle(element);
    let hidden =
      (element instanceof HTMLElement &&
        (element.hidden !== false ||
          element.inert ||
          element.getAttribute("aria-hidden") === "true")) ||
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.opacity === "0" ||
      style.clip === "rect(0px, 0px, 0px, 0px)" ||
      style.clipPath === "inset(50%)" ||
      // Folded away: a closed `<details>` keeps its content laid out, unseen and out of reach.
      element.matches("details:not([open]) > :not(summary)");
    if (
      !hidden &&
      element.parentElement !== null &&
      element !== document.body
    ) {
      hidden = isHidden(element.parentElement);
    }
    hiddenCache.set(element, hidden);
    return hidden;
  };

  const isShown = (element: Element): boolean => {
    if (isHidden(element)) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 1 || rect.height > 1;
  };

  const labelOf = (element: Element): string =>
    clean(
      element.getAttribute("aria-label") ||
        (element as HTMLElement).innerText ||
        element.textContent ||
        element.getAttribute("title") ||
        (element as HTMLInputElement).value
    );

  const describe = (element: Element): string => {
    const tag = element.tagName.toLowerCase();
    const role = element.getAttribute("role");
    const testId = element.getAttribute("data-testid");
    const text = labelOf(element).slice(0, 50);
    return `${tag}${role ? `[role=${role}]` : ""}${testId ? `[data-testid=${testId}]` : ""}${text ? ` "${text}"` : ""}`;
  };

  const ownText = (element: Element): string =>
    clean(
      Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent)
        .join(" ")
    );

  const dialogs = Array.from(
    document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"], dialog[open]'
    )
  ).filter(isShown);
  const activeView: ParentNode = dialogs.at(-1) ?? document;

  const layout: LayoutIssue[] = [];

  // 1a. A desktop program's document scrolls: something escapes its pane. Hidden elements
  // count too (an absolutely placed, visually hidden input still stretches the document);
  // the culprit is the one reaching furthest, the deepest of equals.
  const scroller = document.scrollingElement ?? root;
  const excessY = scroller.scrollHeight - window.innerHeight;
  const excessX = scroller.scrollWidth - window.innerWidth;
  if (options.desktop && (excessY > 1 || excessX > 1)) {
    let culprit: Element | null = null;
    let reach = 0;
    let depth = -1;
    for (const element of Array.from(document.body.querySelectorAll("*"))) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const over = Math.max(
        rect.bottom + window.scrollY - window.innerHeight,
        rect.right + window.scrollX - window.innerWidth
      );
      let level = 0;
      for (
        let node = element.parentElement;
        node !== null;
        node = node.parentElement
      )
        level += 1;
      if (
        over > reach + 0.5 ||
        (over > reach - 0.5 && over > 0 && level > depth)
      ) {
        culprit = element;
        reach = Math.max(reach, over);
        depth = level;
      }
    }
    layout.push({
      rule: "layout.document-scroll",
      target: culprit === null ? "" : describe(culprit),
      detail: `+${Math.max(0, Math.round(excessY))}px aşağı, +${Math.max(0, Math.round(excessX))}px yana`,
    });
  }

  // 1b. A web page scrolls sideways (a desktop program's is 1a).
  if (!options.desktop && root.scrollWidth > viewportWidth + 1) {
    const culprits = Array.from(document.body.querySelectorAll("*"))
      .filter(
        (element) =>
          element.getBoundingClientRect().right > viewportWidth + 1 &&
          element.firstElementChild === null &&
          isShown(element)
      )
      .slice(0, 3)
      .map(describe);
    layout.push({
      rule: "overflow.page",
      target: culprits.join(" | "),
      detail: `${root.scrollWidth}px / ${viewportWidth}px`,
    });
  }

  const SKIP = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEMPLATE",
    "CODE",
    "PRE",
    "KBD",
  ]);
  const all = Array.from(document.body.querySelectorAll("*")).filter(
    (element) =>
      !SKIP.has(element.tagName) &&
      element.closest("svg, [data-qa-ignore]") === null &&
      isShown(element)
  );

  /**
   * An account's statement: every cell of its "Bakiye" column says borçlu, alacaklı or nothing owed.
   * Before the first movement it is known by the columns that only a statement has together.
   */
  const isStatement = (table: HTMLTableElement): boolean => {
    const heads = Array.from(table.tHead?.rows ?? []).at(-1)?.cells ?? [];
    const names = Array.from(heads, (head) => clean(head.textContent));
    const place = names.indexOf("Bakiye");
    if (place < 0) return false;
    const said = Array.from(table.tBodies)
      .flatMap((body) => Array.from(body.rows))
      .filter((row) => row.cells.length === heads.length)
      .map((row) => clean((row.cells[place] as Element).textContent));
    if (said.length === 0)
      return names.includes("Tarih") && names.includes("Ödenen");
    return said.every((text) => /(?:borçlu|alacaklı)$|^[–—]$/u.test(text));
  };
  const statements = new Set(
    Array.from(document.body.querySelectorAll("table")).filter(isStatement)
  );

  /** An amount in kuruş, a dash for none; null for what is no amount in lira. */
  const kurusOf = (text: string): number | null => {
    if (/^[–—]$/u.test(text)) return 0;
    const [, sign, lira, kurus] =
      /^([-−]?)\s*(\d[\d.]*),(\d{2})\s*(?:TL|₺)$/u.exec(text) ?? [];
    if (lira === undefined || kurus === undefined) return null;
    const amount = Number(lira.replace(/\./g, "") + kurus);
    return sign === "" ? amount : -amount;
  };
  const nets = new Set<Element>();
  /** Knows "Net" among named figures, only when it is what came less what went. */
  const readNet = (names: string[], values: Element[]): void => {
    const at = (name: string): Element | undefined =>
      values[names.indexOf(name)];
    const net = at("Net");
    if (net === undefined) return;
    const [came, went, left] = [at("Tutar"), at("Çıkan"), net].map((cell) =>
      cell === undefined ? null : kurusOf(clean(cell.textContent))
    );
    if (came == null || went == null || left !== came - went) return;
    for (const part of [net, ...Array.from(net.querySelectorAll("*"))])
      nets.add(part);
  };
  for (const table of Array.from(
    document.body.querySelectorAll('table, [role="grid"], [role="table"]')
  )) {
    const names = Array.from(
      table.querySelectorAll('th, [role="columnheader"]')
    ).map((head) => clean(head.textContent));
    for (const row of Array.from(table.querySelectorAll('tr, [role="row"]'))) {
      const cells = Array.from(
        row.querySelectorAll('td, [role="gridcell"], [role="cell"]')
      );
      if (cells.length === names.length) readNet(names, cells);
    }
  }
  // The totals under a report: "Net: 660,00 TL".
  for (const totals of Array.from(
    document.body.querySelectorAll(".hd-report__totals")
  )) {
    const values = Array.from(totals.querySelectorAll("strong"));
    readNet(
      values.map((value) =>
        clean(value.parentElement?.textContent).replace(/:.*$/u, "")
      ),
      values
    );
  }

  // 2. Clipped text: cut without an ellipsis, or with one but without the full text at hand.
  const texts: TextUnit[] = [];
  for (const element of all) {
    const text = ownText(element);
    const placeholder = clean(element.getAttribute("placeholder"));
    const title = clean(element.getAttribute("title"));
    const ariaLabel = clean(element.getAttribute("aria-label"));
    const inShell = element.closest(options.shell) !== null;
    const statement = statements.has(
      element.closest("table") as HTMLTableElement
    )
      ? { isStatement: true as const }
      : {};
    const net = nets.has(element) ? { isNet: true as const } : {};
    // A paper's preview: its frame is closed to scripts, what it was given is not.
    if (element instanceof HTMLIFrameElement && element.srcdoc !== "") {
      const paper = new DOMParser().parseFromString(
        element.srcdoc,
        "text/html"
      );
      for (const unread of paper.querySelectorAll("style, script"))
        unread.remove();
      // Between two blocks there is no space in `textContent`: two numbers would read as one.
      const walker = paper.createTreeWalker(paper.body, NodeFilter.SHOW_TEXT);
      const lines: string[] = [];
      while (walker.nextNode() !== null)
        lines.push(clean(walker.currentNode.textContent));
      texts.push({
        text: lines.filter((line) => line !== "").join("\n"),
        where: describe(element),
        inShell,
        kind: "paper",
      });
    }
    if (text !== "") {
      texts.push({
        text,
        where: describe(element),
        inShell,
        ...(element.tagName === "LABEL" ? { kind: "label" } : {}),
        ...statement,
        ...net,
      });
    }
    for (const value of [placeholder, title, ariaLabel]) {
      if (value !== "")
        texts.push({
          text: value,
          where: describe(element),
          inShell,
          ...statement,
          ...net,
        });
    }
    if (element.getAttribute("data-qa-kind") === "money") {
      const value = clean(element.textContent);
      if (value !== "") {
        texts.push({
          text: value,
          where: describe(element),
          inShell,
          kind: "money",
          ...statement,
        });
      }
    }
    if (text === "" || element.clientWidth === 0) continue;
    const style = getComputedStyle(element);
    const clipsX =
      element.scrollWidth > element.clientWidth + 1 &&
      (style.overflowX === "hidden" || style.overflowX === "clip");
    const clipsY =
      element.scrollHeight > element.clientHeight + 2 &&
      (style.overflowY === "hidden" || style.overflowY === "clip");
    if (!clipsX && !clipsY) continue;
    const lineClamp = style.getPropertyValue("-webkit-line-clamp");
    const hasEllipsis =
      style.textOverflow === "ellipsis" ||
      (lineClamp !== "" && lineClamp !== "none");
    const hasFullText =
      element.closest("[title], [aria-label], [aria-describedby]") !== null;
    if (!hasEllipsis) {
      layout.push({
        rule: "overflow.clipped-text",
        target: describe(element),
        detail: `${element.scrollWidth}x${element.scrollHeight} > ${element.clientWidth}x${element.clientHeight}`,
      });
    } else if (!hasFullText) {
      layout.push({
        rule: "overflow.ellipsis-no-tooltip",
        target: describe(element),
        detail: `${element.scrollWidth}px > ${element.clientWidth}px`,
      });
    }
  }

  // 3. Controls out of reach: off the window sideways, below a fixed or dialog frame, or cut
  // by an ancestor that hides its overflow. A scrolling ancestor brings them into reach.
  const CONTROLS =
    'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="link"], [role="menuitem"], [role="checkbox"], [role="radio"], [role="switch"], [role="combobox"]';
  for (const control of all.filter((element) => element.matches(CONTROLS))) {
    const rect = control.getBoundingClientRect();
    let reason = "";
    let framed = false;
    let scrolled = false;
    for (
      let node = control.parentElement;
      node !== null && node !== document.body && reason === "";
      node = node.parentElement
    ) {
      const style = getComputedStyle(node);
      const scrolls = /auto|scroll/.test(
        `${style.overflowX} ${style.overflowY}`
      );
      if (scrolls) {
        scrolled = true;
        break;
      }
      if (style.position === "fixed" || node.matches('[role="dialog"], dialog'))
        framed = true;
      if (/hidden|clip/.test(`${style.overflowX} ${style.overflowY}`)) {
        const box = node.getBoundingClientRect();
        if (
          rect.left < box.left - 1 ||
          rect.right > box.right + 1 ||
          rect.top < box.top - 1 ||
          rect.bottom > box.bottom + 1
        ) {
          reason = `cut by ${describe(node)}`;
        }
      }
    }
    if (scrolled) continue;
    if (reason === "" && (rect.right > viewportWidth + 1 || rect.left < -1)) {
      reason = `x ${Math.round(rect.left)}..${Math.round(rect.right)} / ${viewportWidth}`;
    }
    if (
      reason === "" &&
      framed &&
      (rect.bottom > viewportHeight + 1 || rect.top < -1)
    ) {
      reason = `y ${Math.round(rect.top)}..${Math.round(rect.bottom)} / ${viewportHeight}`;
    }
    if (reason !== "") {
      layout.push({
        rule: "overflow.offscreen-control",
        target: describe(control),
        detail: reason,
      });
    }
  }

  // 4. A screen or a list whose data did not load: app-kit's failure state stands in its place.
  for (const failed of all.filter((element) =>
    element.matches('.hd-pattern-state[role="alert"]')
  ))
    layout.push({
      rule: "error.load",
      target: describe(failed),
      detail: clean(failed.querySelector("p")?.textContent),
    });

  const tagList = (selector: string, attribute: string): LabelledItem[] => {
    const items: LabelledItem[] = [];
    let index = 0;
    for (const element of Array.from(document.querySelectorAll(selector))) {
      element.removeAttribute(attribute);
      if (!isShown(element)) continue;
      element.setAttribute(attribute, String(index));
      items.push({ label: labelOf(element), index });
      index += 1;
    }
    return items;
  };

  const menu = tagList(options.menuItems, "data-qa-menu");
  const bottomBar = tagList(options.bottomBarItems, "data-qa-bottom");
  const tabs = tagList('[role="tab"]', "data-qa-tab");

  // One primary per view: the open dialog's, else the page's outside dialogs.
  const primaries = Array.from(activeView.querySelectorAll(options.primary))
    .filter(
      (element) =>
        isShown(element) &&
        (activeView !== document ||
          element.closest('[role="dialog"], dialog') === null)
    )
    .map(describe);

  // The sentinel's controls, in the active view, enabled; keyed by role, label and position.
  const TOGGLE_ROLES = [
    "switch",
    "checkbox",
    "radio",
    "menuitemcheckbox",
    "menuitemradio",
  ];
  const isNativeToggle = (element: Element): element is HTMLInputElement =>
    element instanceof HTMLInputElement &&
    (element.type === "checkbox" || element.type === "radio");
  const isRadio = (element: Element): boolean =>
    (isNativeToggle(element) && element.type === "radio") ||
    ["radio", "menuitemradio"].includes(element.getAttribute("role") ?? "");
  const stateOf = (element: Element): string | undefined => {
    if (isNativeToggle(element)) return String(element.checked);
    if (TOGGLE_ROLES.includes(element.getAttribute("role") ?? "")) {
      return element.getAttribute("aria-checked") ?? "false";
    }
    return element.getAttribute("aria-pressed") ?? undefined;
  };
  // A radio's group: the native ones of one name in one form, or one radiogroup's ARIA ones.
  const groupOf = (element: Element): Element[] => {
    if (isNativeToggle(element)) {
      return Array.from(
        (element.form ?? document).querySelectorAll<HTMLInputElement>(
          'input[type="radio"]'
        )
      ).filter((other) => other.name === element.name && element.name !== "");
    }
    const group = element.closest('[role="radiogroup"]');
    return group === null
      ? []
      : Array.from(
          group.querySelectorAll('[role="radio"], [role="menuitemradio"]')
        );
  };

  // A table's rows bring the same controls again. Of a column every wording is kept once, up to
  // five of them (a column of names has as many as rows), and all of the last row.
  const WORDINGS = 5;
  const columns = new Map<Element, Map<string, Set<string>>>();
  const isRepeated = (element: Element, text: string): boolean => {
    const row = element.closest('tbody > tr, [role="grid"] [role="row"]');
    const cell = element.closest('td, th, [role="gridcell"], [role="cell"]');
    if (row === null || cell === null || !row.contains(cell)) return false;
    const table = row.parentElement as Element;
    const column = `${Array.from(row.children).indexOf(cell)}|${element.getAttribute("role") ?? element.tagName}`;
    const kept = columns.get(table) ?? new Map<string, Set<string>>();
    columns.set(table, kept);
    const wordings = kept.get(column) ?? new Set<string>();
    kept.set(column, wordings);
    if (!wordings.has(text) && wordings.size < WORDINGS) {
      wordings.add(text);
      return false;
    }
    return row !== Array.from(table.children).findLast(isShown);
  };

  const seen = new Map<string, number>();
  const controls: ControlInfo[] = [];
  const keys = new Map<Element, string>();
  for (const element of Array.from(
    document.querySelectorAll("[data-qa-control]")
  )) {
    element.removeAttribute("data-qa-control");
  }
  for (const element of Array.from(
    activeView.querySelectorAll(options.controls)
  )) {
    // A native checkbox or radio is often drawn by its label, the input itself hidden.
    const label =
      isNativeToggle(element) && !isShown(element)
        ? (Array.from(element.labels as NodeListOf<HTMLLabelElement>).find(
            isShown
          ) ?? null)
        : element;
    if (
      label === null ||
      !isShown(label) ||
      // Disabled, or the current page or tab: a click there rightly changes nothing.
      element.matches(
        ':disabled, [aria-disabled="true"], [aria-current="page"], [aria-current="true"], [aria-selected="true"]'
      ) ||
      (activeView === document &&
        element.closest('[role="dialog"], dialog') !== null) ||
      // ui marks a control whose effect is the operating system's (file picker, print dialog).
      element.closest("[data-qa-native]") !== null
    ) {
      continue;
    }
    // A native toggle's value ("on") is no name; its label is.
    const firstLabel = isNativeToggle(element)
      ? element.labels?.[0]
      : undefined;
    const text =
      clean(element.getAttribute("aria-label")) ||
      (firstLabel === undefined ? labelOf(element) : labelOf(firstLabel));
    const base = `${element.getAttribute("role") ?? element.tagName.toLowerCase()}|${text}`;
    const nth = seen.get(base) ?? 0;
    seen.set(base, nth + 1);
    const key = `${base}|${nth}`;
    keys.set(element, key);
    label.setAttribute("data-qa-control", String(controls.length));
    const state = stateOf(element);
    // The strip shows one name twice when two tabs hold the same page: pressing either does the same.
    const sameTab =
      nth > 0 && element.matches(".hd-tab-strip__name, .hd-tab-strip__close");
    controls.push({
      key,
      label: text,
      inShell: element.closest(options.shell) !== null,
      ...(state === undefined ? {} : { state }),
      // A chosen radio: choosing it again rightly changes nothing.
      ...(isRadio(element) && state === "true" ? { passive: true } : {}),
      // One row of the live stack; an alert drawn in the page stays and is not one.
      ...(element.closest(
        '[role="region"][aria-live] :is([role="status"], [role="alert"])'
      ) === null
        ? {}
        : { inNotice: true }),
      ...(element.hasAttribute("data-qa-tour") ? { startsTour: true } : {}),
      ...(element.matches(".hd-tab-strip__close") ? { closesTab: true } : {}),
      ...(sameTab || isRepeated(element, text) ? { repeated: true } : {}),
    });
  }
  // A radio is put back by choosing its group's chosen one again.
  for (const [element, key] of keys) {
    if (!isRadio(element) || stateOf(element) === "true") continue;
    const chosen = groupOf(element).find((other) => stateOf(other) === "true");
    const restoreKey = chosen === undefined ? undefined : keys.get(chosen);
    const control = controls.find((entry) => entry.key === key) as ControlInfo;
    // Without a chosen one there is nothing to put back: the radio is left unclicked.
    if (restoreKey === undefined) control.passive = true;
    else control.restoreKey = restoreKey;
  }

  const links = Array.from(
    document.querySelectorAll<HTMLAnchorElement>("a[href]")
  )
    .filter(
      (anchor) =>
        isShown(anchor) &&
        anchor.target !== "_blank" &&
        !anchor.hasAttribute("download") &&
        anchor.origin === location.origin
    )
    .map((anchor) => anchor.href);

  // The visible heading: a program may keep other screens' headings in the DOM, hidden.
  const heading =
    Array.from(
      document.querySelectorAll('h1, [role="heading"][aria-level="1"]')
    ).find(isShown) ??
    Array.from(document.querySelectorAll('h2, h3, [role="heading"]')).find(
      isShown
    ) ??
    null;
  const current = Array.from(document.querySelectorAll(options.menuItems)).find(
    (element) =>
      isShown(element) &&
      ["page", "true"].includes(element.getAttribute("aria-current") ?? "")
  );

  // 2.6: inside the window and inside every pane that clips it (a scrolled-away card is not seen).
  const isInView = (element: Element): boolean => {
    const rect = element.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= viewportHeight) return false;
    for (
      let node = element.parentElement;
      node !== null && node !== document.body;
      node = node.parentElement
    ) {
      if (getComputedStyle(node).overflowY === "visible") continue;
      const pane = node.getBoundingClientRect();
      if (rect.bottom <= pane.top || rect.top >= pane.bottom) return false;
    }
    return true;
  };
  const plain = (value: string): string =>
    value.toLocaleLowerCase("tr-TR").replace(/\s+/g, " ").trim();
  const headingsInView = Array.from(
    document.querySelectorAll('h1, h2, h3, [role="heading"]')
  )
    .filter((element) => isShown(element) && isInView(element))
    .map((element) => plain(labelOf(element)))
    .filter((label) => label !== "");
  // A section list's mark (`aria-current` outside the menu) leads somewhere only when that
  // section's heading is on screen: marked but scrolled away shows the user nothing (2.6).
  const marked = Array.from(
    document.querySelectorAll(
      '[aria-current="page"], [aria-current="true"], [role="tab"][aria-selected="true"]'
    )
  )
    .filter(isShown)
    .filter((element) => {
      if (element.getAttribute("role") === "tab") return true;
      if (element.matches(options.menuItems)) return true;
      // The crumb's current step is the page's own name, whatever its heading says (3.20.2): a work
      // order's number over the vehicle's plate.
      if (element.closest(options.crumb) !== null) return true;
      const label = plain(labelOf(element));
      return headingsInView.some(
        (heading) => heading.includes(label) || label.includes(heading)
      );
    })
    .map(labelOf);

  return {
    url: location.href,
    heading: heading === null ? "" : labelOf(heading),
    activeNav: current === undefined ? "" : labelOf(current),
    marked,
    layout,
    texts,
    menu,
    bottomBar,
    tabs,
    primaries,
    controls,
    links: [...new Set(links)],
    hasDialog: dialogs.length > 0,
  };
};

export type {
  ControlInfo,
  InspectOptions,
  LabelledItem,
  LayoutIssue,
  PageInspection,
  TextUnit,
};
export default inspectPage;
