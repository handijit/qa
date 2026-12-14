import { SEVERITY_LABELS } from "./severity.helper";
import type { QaReport } from "../types";

const escape = (value: string): string =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * The contact sheet: one row per screen, one thumbnail per size and theme (a diff image beside
 * a changed one), the screen's findings under it. Self-contained HTML next to `shots/`.
 */
const renderContactSheet = (report: QaReport): string => {
  const rows = report.screens.map((screen) => {
    const findings = report.findings.filter(
      (finding) => finding.screen === screen.name
    );
    const shots = screen.shots
      .map(
        (shot) => `<figure class="${shot.theme}">
<a href="${escape(shot.file)}"><img loading="lazy" src="${escape(shot.file)}" alt="${escape(`${screen.name} ${shot.viewport} ${shot.theme}`)}"></a>
${shot.diff === undefined ? "" : `<a href="${escape(shot.diff)}"><img loading="lazy" src="${escape(shot.diff)}" alt="fark"></a>`}
<figcaption>${shot.viewport} · ${shot.theme === "light" ? "açık" : "koyu"}${shot.diff === undefined ? "" : " · farklı"}</figcaption>
</figure>`
      )
      .join("\n");
    const list =
      findings.length === 0
        ? ""
        : `<ul>${findings
            .map(
              (finding) =>
                `<li class="${finding.severity}"><b>${SEVERITY_LABELS[finding.severity]}</b> ${escape(finding.message)}${finding.target === undefined ? "" : ` <code>${escape(finding.target)}</code>`}</li>`
            )
            .join("")}</ul>`;
    return `<section><h2>${escape(screen.name)} <small>${findings.length} bulgu</small></h2>
<div class="shots">${shots}</div>${list}</section>`;
  });
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(report.product)} QA</title>
<style>
:root { color-scheme: light dark; font: 14px/1.5 system-ui, sans-serif; }
body { margin: 24px; }
.shots { display: flex; flex-wrap: wrap; gap: 12px; }
figure { margin: 0; width: 240px; }
figure img { width: 100%; border: 1px solid #8888; display: block; }
figcaption { font-size: 12px; opacity: 0.8; }
li.critical, li.high { color: #c62828; }
li.medium { color: #a15c00; }
code { font-size: 12px; }
</style>
</head>
<body>
<h1>${escape(report.product)}: ekran turu</h1>
<p>${report.screens.length} ekran · ${report.summary.total} bulgu · ${report.exitCode === 0 ? "geçti" : "kaldı"}</p>
${rows.join("\n")}
</body>
</html>
`;
};

export { renderContactSheet };
