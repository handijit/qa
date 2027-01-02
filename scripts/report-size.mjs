import { existsSync, readFileSync } from "node:fs";
import { brotliCompressSync, gzipSync } from "node:zlib";

// The ES module is what Node loads in the consumer's Playwright run; it has a gzip budget,
// generous against the unminified text and tight enough to catch a bundled dependency.
const BUDGETS = {
  // 3.1: the order rules (TASARIM §6) and their probes (30.6 kB measured).
  // 3.3: balance, flaky-click and native-box checks (33.1 kB measured).
  // 3.5: the tour-animation checks (35.08 kB measured on Linux).
  // 3.6: the card padding and heading rules, the settle-then-tag click (37.77 kB measured).
  // 3.8: Back, the crumb and Enter, their two probes (40.25 kB measured).
  // 3.9: the date and number rules, the launch environment (41.87 kB measured).
  // 3.10: the overlap probe (44.44 kB measured).
  // 3.15: the imports phase and its two probes (51.55 kB measured).
  // 3.23: the scopes, the engine's screen list and the program-change guard (62.82 kB measured).
  // 3.24: the look probe, the lists check and the rules on trial (69.90 kB measured).
  // 3.27: the strip of tabs and the frame around the page (73.77 kB measured).
  // 3.28.3: the money left of a day, proved by its own row (78.06 kB measured).
  // 3.28.5: the seen part of a target and the empty statement (78.94 kB measured on GitHub).
  "build/index.mjs": 79_730,
};
const OUTPUTS = [
  ...Object.keys(BUDGETS),
  "build/index.cjs",
  "build/index.d.ts",
];

const missing = OUTPUTS.filter((file) => !existsSync(file));
if (missing.length > 0) {
  console.error(
    `report-size: missing ${missing.join(", ")}; run "npm run build" first`
  );
  process.exit(1);
}

const formatBytes = (bytes) => `${(bytes / 1000).toFixed(2)} kB`;

const rows = OUTPUTS.map((file) => {
  const content = readFileSync(file);
  return {
    file,
    raw: content.length,
    gzip: gzipSync(content, { level: 9 }).length,
    brotli: brotliCompressSync(content).length,
  };
});

console.log("| File | Raw | Gzip | Brotli | Gzip budget |");
console.log("| --- | --- | --- | --- | --- |");
for (const { file, raw, gzip, brotli } of rows) {
  const budget = BUDGETS[file];
  console.log(
    `| \`${file}\` | ${formatBytes(raw)} | ${formatBytes(gzip)} | ${formatBytes(brotli)} | ${budget === undefined ? "" : formatBytes(budget)} |`
  );
}

const over = rows.filter(
  ({ file, gzip }) => BUDGETS[file] !== undefined && gzip > BUDGETS[file]
);
for (const { file, gzip } of over) {
  console.error(
    `report-size: ${file} is ${gzip} B gzip, over its ${BUDGETS[file]} B budget`
  );
}
if (over.length > 0) process.exit(1);
console.log("\nThe entry is within its gzip budget.");
