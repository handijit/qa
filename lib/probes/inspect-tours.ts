// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.
//
// The guided tours (TASARIM §11 "Rehber turları", 3.4): "list" reads the tours a help panel
// offers (`data-qa-tour`, app-kit), "state" the open tour (ui's `Tour`: `data-ui-tour`, its step
// and the steps it passed over as missing). 3.5: the step's animation (ui's `TourMotion`,
// `data-tour-motion`): its variant, its drawing, and whether it moves. 3.21: "menu" reads the items
// of the left menu, and "state" which of them the step shows.

type TourEntry = { id: string; title: string };
/** A step's animation: what it shows, its markup, and whether a loop runs (or motion is reduced). */
type TourMotionState = { variant: string; drawing: string; isMoving: boolean };
/**
 * Why what a step shows cannot be pressed (3.13): switched off, something else over it, or (3.28.5)
 * no part of it on the screen.
 */
type TourBlocked = "covered" | "disabled" | "hidden";
type TourState = {
  step: string;
  missing: string[];
  blocked: TourBlocked | null;
  motion: TourMotionState | null;
  /** The item of the left menu the step shows, by its name. */
  menuItem: string | null;
} | null;

const inspectTours = (
  mode: "list" | "menu" | "state"
): TourEntry[] | string[] | TourState => {
  // The left menu's items: a navigation's links outside the page, its top bar and a dialog.
  const isMenuItem = (element: Element): boolean =>
    element.matches("nav a, nav button") &&
    element.closest('main, header, dialog, [role="dialog"], [data-ui-tour]') ===
      null;
  // ui's menu label carries its text as a title; the count beside it is no part of the name.
  const nameOf = (item: Element): string =>
    (
      item.querySelector("[title]")?.getAttribute("title") ??
      item.getAttribute("aria-label") ??
      String(item.textContent)
    )
      .replace(/\s+/g, " ")
      .trim();
  if (mode === "menu")
    return Array.from(document.querySelectorAll("nav a, nav button"))
      .filter(
        (element) =>
          isMenuItem(element) &&
          // A closed group's links, and the menu of a narrow window, are not on the screen.
          element.closest("[hidden]") === null &&
          (typeof element.checkVisibility !== "function" ||
            element.checkVisibility())
      )
      .map(nameOf);
  if (mode === "list") {
    return Array.from(document.querySelectorAll("[data-qa-tour]")).map(
      (element) => ({
        id: element.getAttribute("data-qa-tour") as string,
        // app-kit names the tour apart from its summary (`data-qa-tour-title`, 4.4.1).
        title: (
          element.getAttribute("data-qa-tour-title") ??
          String(element.textContent)
        )
          .replace(/\s+/g, " ")
          .trim(),
      })
    );
  }
  const tour = document.querySelector("[data-ui-tour]");
  if (tour === null) return null;
  const svg = tour.querySelector("[data-tour-motion]");
  const motion =
    svg === null
      ? null
      : {
          variant: svg.getAttribute("data-tour-motion") as string,
          drawing: svg.innerHTML,
          // A loop that stands still looks broken; with reduced motion standing still is right.
          isMoving:
            window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ===
              true ||
            typeof svg.getAnimations !== "function" ||
            svg.getAnimations({ subtree: true }).length > 0,
        };
  /**
   * The part of a box that is seen: inside the window and every box that scrolls around `element`
   * (3.28.5). A program's page scrolls over a bar that does not, and a long card runs under it.
   */
  const seenPart = (
    box: DOMRect,
    element: Element | null
  ): { x: number; y: number } | null => {
    let [left, top] = [Math.max(box.left, 0), Math.max(box.top, 0)];
    let right = Math.min(box.right, window.innerWidth);
    let bottom = Math.min(box.bottom, window.innerHeight);
    // What is fixed is cut by the window alone.
    const around = (node: Element | null): Element | null =>
      node === null || getComputedStyle(node).position === "fixed"
        ? null
        : node.parentElement;
    for (let node = around(element); node !== null; node = around(node)) {
      if (node === document.body || node === document.documentElement) break;
      const { overflowX, overflowY } = getComputedStyle(node);
      const edge = node.getBoundingClientRect();
      if (
        /auto|scroll/.test(overflowY) &&
        node.scrollHeight > node.clientHeight
      ) {
        const start = edge.top + node.clientTop;
        top = Math.max(top, start);
        bottom = Math.min(bottom, start + node.clientHeight);
      }
      if (
        /auto|scroll/.test(overflowX) &&
        node.scrollWidth > node.clientWidth
      ) {
        const start = edge.left + node.clientLeft;
        left = Math.max(left, start);
        right = Math.min(right, start + node.clientWidth);
      }
    }
    return right - left < 1 || bottom - top < 1
      ? null
      : { x: (left + right) / 2, y: (top + bottom) / 2 };
  };
  /**
   * What the step shows: ui 4.23 marks it. Before that the spotlight's box tells: ui drew the frame as
   * far out on every side of the target, so the target is the one whose box is the frame's, evenly
   * smaller.
   */
  const marked = document.querySelector("[data-ui-tour-target]");
  let shown = marked;
  const blockedBy = (): TourBlocked | null => {
    const frame = tour.querySelector<HTMLElement>(
      ':scope > [aria-hidden="true"]'
    );
    const [top, left, width, height] = ["top", "left", "width", "height"].map(
      (side) => parseFloat(String(frame?.style.getPropertyValue(side)))
    ) as [number, number, number, number];
    // A card without a target.
    if (![top, left, width, height].every(Number.isFinite)) return null;
    const area =
      marked?.getBoundingClientRect() ?? new DOMRect(left, top, width, height);
    const point = seenPart(area, marked);
    if (point === null) return "hidden";
    const isTarget = (element: Element): boolean => {
      const box = element.getBoundingClientRect();
      const room = marked === null ? box.left - left : 0;
      return (
        room > -1 &&
        [
          box.left - area.left,
          box.top - area.top,
          area.right - box.right,
          area.bottom - box.bottom,
        ].every((side) => Math.abs(side - room) <= 1.5)
      );
    };
    for (
      let node =
        document
          .elementsFromPoint(point.x, point.y)
          .find((element) => !tour.contains(element)) ?? null;
      node !== null;
      node = node.parentElement
    ) {
      if (isTarget(node)) {
        shown ??= node;
        return node.closest(':disabled, [aria-disabled="true"]') === null
          ? null
          : "disabled";
      }
    }
    return "covered";
  };
  const blocked = blockedBy();
  const item = shown?.closest("a, button") ?? null;
  return {
    step: tour.getAttribute("data-tour-step") ?? "",
    missing: (tour.getAttribute("data-tour-missing") ?? "")
      .split(" ")
      .filter(Boolean),
    blocked,
    motion,
    menuItem: item !== null && isMenuItem(item) ? nameOf(item) : null,
  };
};

export type { TourBlocked, TourEntry, TourMotionState, TourState };
export default inspectTours;
