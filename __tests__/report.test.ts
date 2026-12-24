import { describe, expect, test } from "vitest";

import { renderContactSheet } from "../lib/helpers/contact-sheet.helper";
import assertQaPassed from "../lib/modules/assert-qa-passed";
import renderMarkdown from "../lib/modules/render-markdown";
import type { Finding, QaReport } from "../lib/types";

const finding = (overrides: Partial<Finding> = {}): Finding => ({
  screen: "İş emirleri",
  check: "text",
  rule: "text.forbidden",
  severity: "high",
  message: 'Yasak terim "Hesap"',
  target: "a | b",
  ...overrides,
});

const report = (overrides: Partial<QaReport> = {}): QaReport => ({
  product: "Oto <Servis>",
  startedAt: "2026-12-15T09:00:00.000Z",
  finishedAt: "2026-12-15T09:05:00.000Z",
  summary: { critical: 0, high: 1, medium: 1, low: 0, total: 2 },
  checks: ["tour"],
  declared: [],
  imports: [],
  testedHere: [],
  screens: [
    {
      name: "İş emirleri",
      shots: [
        { viewport: "1280x800", theme: "light", file: "shots/a.png" },
        {
          viewport: "1280x800",
          theme: "dark",
          file: "shots/b.png",
          diff: "diffs/b.png",
        },
      ],
    },
    { name: "Bugün", shots: [] },
  ],
  tasks: [
    { name: "G1", clicks: 3, keys: 10, budget: { clicks: 5 }, passed: true },
    {
      name: "G2",
      clicks: 9,
      keys: 0,
      budget: { clicks: 5, keys: 4 },
      passed: false,
    },
  ],
  findings: [
    finding(),
    finding({
      check: "overflow",
      rule: "overflow.page",
      severity: "medium",
      message: "Sayfa yatay kayıyor",
      target: undefined,
      detail: "1400px / 1280px",
      viewport: "1280x800",
      theme: "light",
      alsoIn: ["1440x900/dark"],
    }),
  ],
  failOn: "low",
  exitCode: 1,
  ...overrides,
});

describe("renderMarkdown", () => {
  test("should write the summary, the tasks and the findings by severity", () => {
    const markdown = renderMarkdown(report());
    expect(markdown).toContain("# Oto <Servis>: QA raporu");
    expect(markdown).toContain("2 ekran · 2 ekran görüntüsü");
    expect(markdown).toContain("**Sonuç: kaldı** (eşik: Düşük)");
    expect(markdown).toContain("| Yüksek | 1 |");
    expect(markdown).toContain("| G1 | 3 | 10 | 5 tıklama | geçti |");
    expect(markdown).toContain("| G2 | 9 | 0 | 5 tıklama, 4 tuş | kaldı |");
    expect(markdown).toContain("## Yüksek (1)");
    expect(markdown).toContain(
      '| İş emirleri | `text.forbidden` | Yasak terim "Hesap" | a \\| b |  |'
    );
    expect(markdown).toContain(
      "| Sayfa yatay kayıyor (1400px / 1280px) |  | 1280x800/light, 1440x900/dark |"
    );
    expect(markdown).not.toContain("## Kritik");
  });

  test("should leave the tasks out when there are none and say a clean run passed", () => {
    const markdown = renderMarkdown(
      report({
        tasks: [],
        findings: [],
        exitCode: 0,
        summary: { critical: 0, high: 0, medium: 0, low: 0, total: 0 },
      })
    );
    expect(markdown).toContain("**Sonuç: geçti**");
    expect(markdown).not.toContain("## Görevler");
  });
});

describe("renderContactSheet", () => {
  test("should show every shot, the diff beside it and the screen's findings, escaped", () => {
    const html = renderContactSheet(report());
    expect(html).toContain("<title>Oto &#60;Servis&#62; QA</title>");
    expect(html).toContain('<img loading="lazy" src="shots/a.png"');
    expect(html).toContain('<a href="diffs/b.png">');
    expect(html).toContain("1280x800 · koyu · farklı");
    expect(html).toContain("1280x800 · açık</figcaption>");
    expect(html).toContain("<small>2 bulgu</small>");
    expect(html).toContain(
      '<li class="high"><b>Yüksek</b> Yasak terim &#34;Hesap&#34; <code>a | b</code></li>'
    );
    expect(html).toContain(
      '<li class="medium"><b>Orta</b> Sayfa yatay kayıyor</li>'
    );
    expect(html).toContain("<h2>Bugün <small>0 bulgu</small></h2>");
    expect(html).toContain("kaldı");
    expect(renderContactSheet(report({ exitCode: 0 }))).toContain("geçti");
  });
});

describe("assertQaPassed", () => {
  test("should pass a clean run", () => {
    expect(() => assertQaPassed(report({ exitCode: 0 }))).not.toThrow();
  });

  test("should throw with the first findings listed", () => {
    expect(() => assertQaPassed(report())).toThrow(
      'Oto <Servis>: 2 QA finding(s)\n- [high] İş emirleri: Yasak terim "Hesap" (a | b)\n- [medium] İş emirleri: Sayfa yatay kayıyor'
    );
  });

  test("should cut a long list", () => {
    const many = Array.from({ length: 25 }, (_, i) =>
      finding({ message: `m${i}` })
    );
    expect(() => assertQaPassed(report({ findings: many }))).toThrow(
      /… 5 more$/
    );
  });
});

test("the report should list the engine's screens that were tested here", () => {
  const text = renderMarkdown(
    report({ testedHere: ["Pano", "Müşteri › Sil"] })
  );
  expect(text).toContain(
    "## Motorda yok, burada tam denendi (2)\n\n- Pano\n- Müşteri › Sil\n"
  );
  expect(renderMarkdown(report())).not.toContain("Motorda yok");
  // A report an earlier version wrote.
  expect(renderMarkdown(report({ testedHere: undefined }))).not.toContain(
    "Motorda yok"
  );
});
