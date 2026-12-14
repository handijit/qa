import type { QaReport } from "../types";

const SHOWN = 20;

/**
 * Throws when the run failed (`exitCode` 1), listing the first findings, so a Playwright test
 * fails with the reason in its output.
 */
const assertQaPassed = (report: QaReport): void => {
  if (report.exitCode === 0) return;
  const lines = report.findings
    .slice(0, SHOWN)
    .map(
      (finding) =>
        `- [${finding.severity}] ${finding.screen}: ${finding.message}${finding.target === undefined ? "" : ` (${finding.target})`}`
    );
  const more =
    report.findings.length > SHOWN
      ? [`… ${report.findings.length - SHOWN} more`]
      : [];
  throw new Error(
    [
      `${report.product}: ${report.summary.total} QA finding(s)`,
      ...lines,
      ...more,
    ].join("\n")
  );
};

export default assertQaPassed;
