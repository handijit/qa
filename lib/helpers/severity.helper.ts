import type { Severity } from "../types";

/** Most severe first. */
const SEVERITIES: readonly Severity[] = ["critical", "high", "medium", "low"];

/** The report's names of the severities (TASARIM.md section 12). */
const SEVERITY_LABELS: Record<Severity, string> = {
  critical: "Kritik",
  high: "Yüksek",
  medium: "Orta",
  low: "Düşük",
};

// TASARIM.md section 12: critical = crash or a task that cannot be done; high = misleads or loses
// the user (dead or cut button, forbidden word, technical trace, menu or primary count, budget);
// medium = inconsistency (format, layout); low = cosmetic (a pixel change).
const DEFAULTS: Record<string, Severity> = {
  "error.crash": "critical",
  "task.failed": "critical",
  "tour.unreachable": "high",
  "tour.expected-missing": "medium",
  "tour.step-missing": "high",
  "tour.menu-missing": "high",
  "tour.empty": "high",
  "tour.none": "high",
  "tour.target-blocked": "high",
  "tour.endless": "high",
  "tour.failed": "high",
  "tour.motion-still": "high",
  "tour.motion-alike": "high",
  import: "high",
  "error.page": "high",
  "error.load": "high",
  "error.console": "high",
  "button.no-effect": "high",
  "button.failed": "high",
  "button.wrong-target": "high",
  "button.unopened": "high",
  "button.over-limit": "high",
  "layout.document-scroll": "high",
  "button.not-restored": "high",
  "overflow.offscreen-control": "high",
  text: "high",
  "menu.bottom-bar": "high",
  "primary.count": "high",
  task: "high",
  "layout.hidden-print": "high",
  "layout.overlap": "high",
  "layout.closed-cells": "high",
  "tabs.selected-hidden": "high",
  "link.reference-text": "high",
  "text.balance-label": "high",
  "format.negative-money": "high",
  "format.raw-phone": "high",
  "format.date-locale": "high",
  "nav.back-missing": "high",
  "nav.back-history": "high",
  "nav.crumb-arrow": "high",
  "settings.unknown-section": "high",
  "form.enter-no-action": "high",
  "form.enter-focus": "high",
  "form.lost-typing": "high",
  "form.typing-failed": "high",
  "layout.bare-content": "medium",
  "layout.touching-blocks": "medium",
  "layout.content-width": "medium",
  "layout.single-tab": "medium",
  "layout.clipped-placeholder": "medium",
  "layout.card-padding": "medium",
  "layout.card-heading": "medium",
  "layout.card-actions": "medium",
  "layout.row-actions": "medium",
  "layout.panel-primary": "medium",
  "layout.title-size": "medium",
  "layout.cell-alignment": "medium",
  "layout.unsaid-cells": "high",
  "layout.tabs-move": "high",
  "nav.dialog-left": "high",
  "layout.tab-count": "high",
  "layout.search-moves": "high",
  "layout.second-scroll": "high",
  "layout.pane-gap": "medium",
  "overflow.content": "medium",
  contrast: "medium",
  "menu.unreachable": "high",
  "list.cut": "high",
  "overflow.page": "medium",
  "overflow.clipped-text": "medium",
  "overflow.ellipsis-no-tooltip": "medium",
  format: "medium",
  diff: "low",
};

/**
 * Rules on trial: reported apart, without a say in the result, until their findings in the real programs
 * are counted and right. A rule that is ready leaves this list.
 */
const TRIAL_RULES: ReadonlySet<string> = new Set([
  "overflow.content",
  "contrast.text",
  "layout.cell-alignment",
  "layout.unsaid-cells",
  "menu.unreachable",
  "list.cut",
]);

/** The severity of a rule: an override, else the rule's default, else its family's. */
const severityOf = (
  rule: string,
  overrides: Readonly<Record<string, Severity>>
): Severity => {
  const family = rule.split(".")[0] as string;
  return (
    overrides[rule] ??
    overrides[family] ??
    DEFAULTS[rule] ??
    DEFAULTS[family] ??
    "high"
  );
};

/** `severity` is `threshold` or more severe. */
const isAtLeast = (severity: Severity, threshold: Severity): boolean =>
  SEVERITIES.indexOf(severity) <= SEVERITIES.indexOf(threshold);

export { isAtLeast, SEVERITIES, SEVERITY_LABELS, severityOf, TRIAL_RULES };
