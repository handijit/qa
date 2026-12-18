// Runs inside the page under test; self-contained (see inspect-page.ts).
//
// TASARIM §5 (owner, 18 Dec 2026, S2): Enter in a one-line field runs the form's main action; a
// refused save shows its errors and moves the focus to the first invalid field.

type FormProbe =
  | {
      /** "mark": finds the open dialog's first one-line field and marks it `data-qa-enter`. */
      action: "mark";
    }
  | { action: "read" };

type FormReading = {
  /** "mark": whether a field was marked (its label for the report). */
  field: string | null;
  /** "read": whether the dialog that held the field is still open. */
  isOpen: boolean;
  /** "read": whether a field in it is invalid. */
  hasInvalid: boolean;
  /** "read": whether the focus is on the first invalid field. */
  isFocusOnFirstInvalid: boolean;
};

const inspectForm = (probe: FormProbe): FormReading => {
  // Inside the body: Playwright sends only the function into the page.
  const NOT_TEXT = [
    "button",
    "checkbox",
    "color",
    "file",
    "hidden",
    "image",
    "radio",
    "range",
    "reset",
    "submit",
  ];
  const dialog = (): Element | null =>
    document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]');
  const result: FormReading = {
    field: null,
    isOpen: false,
    hasInvalid: false,
    isFocusOnFirstInvalid: false,
  };
  if (probe.action === "mark") {
    const host = dialog();
    if (host === null) return result;
    const field = Array.from(host.querySelectorAll("input")).find(
      (input) =>
        !NOT_TEXT.includes(input.type) &&
        !input.disabled &&
        !input.readOnly &&
        input.getAttribute("aria-expanded") !== "true" &&
        input.getClientRects().length > 0
    );
    if (field === undefined) return result;
    field.setAttribute("data-qa-enter", "");
    result.field =
      field.labels?.[0]?.textContent?.trim() ??
      field.getAttribute("aria-label") ??
      field.name;
    return result;
  }
  const marked = document.querySelector("[data-qa-enter]");
  const host = marked?.closest('dialog, [role="dialog"]') ?? null;
  marked?.removeAttribute("data-qa-enter");
  result.isOpen =
    host !== null &&
    (host instanceof HTMLDialogElement ? host.open : host.isConnected);
  if (!result.isOpen || host === null) return result;
  const first = host.querySelector('[aria-invalid="true"]');
  result.hasInvalid = first !== null;
  result.isFocusOnFirstInvalid =
    first !== null &&
    (document.activeElement === first ||
      first.contains(document.activeElement));
  return result;
};

export type { FormProbe, FormReading };
export default inspectForm;
