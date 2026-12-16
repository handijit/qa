// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.
//
// The guided tours (TASARIM §11 "Rehber turları", 3.4): "list" reads the tours a help panel
// offers (`data-qa-tour`, app-kit), "state" the open tour (ui's `Tour`: `data-ui-tour`, its step
// and the steps it passed over as missing). 3.5: the step's animation (ui's `TourMotion`,
// `data-tour-motion`): its variant, its drawing, and whether it moves.

type TourEntry = { id: string; title: string };
/** A step's animation: what it shows, its markup, and whether a loop runs (or motion is reduced). */
type TourMotionState = { variant: string; drawing: string; isMoving: boolean };
type TourState = {
  step: string;
  missing: string[];
  motion: TourMotionState | null;
} | null;

const inspectTours = (mode: "list" | "state"): TourEntry[] | TourState => {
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
  return {
    step: tour.getAttribute("data-tour-step") ?? "",
    missing: (tour.getAttribute("data-tour-missing") ?? "")
      .split(" ")
      .filter(Boolean),
    motion,
  };
};

export type { TourEntry, TourMotionState, TourState };
export default inspectTours;
