import { SEVERITIES, SEVERITY_LABELS } from "../helpers/severity.helper";
import type { Finding, QaReport } from "../types";

// A table cell must not break the table.
const cell = (value: string): string =>
  value.replace(/\|/g, "\\|").replace(/\s+/g, " ");

const placeOf = (finding: Finding): string =>
  [
    [finding.viewport, finding.theme].filter(Boolean).join("/"),
    ...(finding.alsoIn ?? []),
  ]
    .filter((part) => part !== "")
    .join(", ");

/** The report as Markdown (Turkish): the summary, the tasks, then the findings by severity. */
const renderMarkdown = (report: QaReport): string => {
  const lines = [
    `# ${report.product}: QA raporu`,
    "",
    `${report.startedAt} – ${report.finishedAt} · ${report.screens.length} ekran · ${report.screens.reduce((sum, screen) => sum + screen.shots.length, 0)} ekran görüntüsü`,
    "",
    `**Sonuç: ${report.exitCode === 0 ? "geçti" : "kaldı"}** (eşik: ${SEVERITY_LABELS[report.failOn]})`,
    "",
    "| Önem | Bulgu |",
    "| --- | --- |",
    ...SEVERITIES.map(
      (severity) =>
        `| ${SEVERITY_LABELS[severity]} | ${report.summary[severity]} |`
    ),
    `| **Toplam** | **${report.summary.total}** |`,
  ];
  const { testedHere = [] } = report;
  if (testedHere.length > 0)
    lines.push(
      "",
      `## Motorda yok, burada tam denendi (${testedHere.length})`,
      "",
      ...testedHere.map((name) => `- ${name}`)
    );
  if (report.tasks.length > 0) {
    lines.push(
      "",
      "## Görevler",
      "",
      "| Görev | Tıklama | Tuş | Bütçe | Sonuç |",
      "| --- | --- | --- | --- | --- |"
    );
    for (const task of report.tasks) {
      const budget = `${task.budget.clicks} tıklama${task.budget.keys === undefined ? "" : `, ${task.budget.keys} tuş`}`;
      lines.push(
        `| ${cell(task.name)} | ${task.clicks} | ${task.keys} | ${budget} | ${task.passed ? "geçti" : "kaldı"} |`
      );
    }
  }
  const { trial = [] } = report;
  const sections = [
    ...SEVERITIES.map(
      (severity) =>
        [
          SEVERITY_LABELS[severity],
          report.findings.filter((finding) => finding.severity === severity),
        ] as const
    ),
    ["Denemedeki kurallar, sonucu değiştirmez", trial] as const,
  ];
  for (const [title, findings] of sections) {
    if (findings.length === 0) continue;
    lines.push(
      "",
      `## ${title} (${findings.length})`,
      "",
      "| Ekran | Kural | Bulgu | Hedef | Nerede |",
      "| --- | --- | --- | --- | --- |"
    );
    for (const finding of findings) {
      const message =
        finding.detail === undefined
          ? finding.message
          : `${finding.message} (${finding.detail})`;
      lines.push(
        `| ${cell(finding.screen)} | \`${finding.rule}\` | ${cell(message)} | ${cell(finding.target ?? "")} | ${cell(placeOf(finding))} |`
      );
    }
  }
  return `${lines.join("\n")}\n`;
};

export default renderMarkdown;
