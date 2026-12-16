// Runs inside the page under test (Playwright serialises it with `Function.prototype.toString`):
// it must not reference anything outside its own body, and imports only types.
//
// The guided tours (TASARIM §11 "Rehber turları", 3.4): "list" reads the tours a help panel
// offers (`data-qa-tour`, app-kit), "state" the open tour (ui's `Tour`: `data-ui-tour`, its step
// and the steps it passed over as missing).

type TourEntry = { id: string; title: string };
type TourState = { step: string; missing: string[] } | null;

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
  return {
    step: tour.getAttribute("data-tour-step") ?? "",
    missing: (tour.getAttribute("data-tour-missing") ?? "")
      .split(" ")
      .filter(Boolean),
  };
};

export type { TourEntry, TourState };
export default inspectTours;
