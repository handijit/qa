#!/bin/sh
# The gate measures the source; this measures the tarball a consumer installs. It packs the built
# package, installs the tarball into an empty project and loads it by its published name as an ES
# module and as CommonJS, then runs the config defaults, the text scan and the report through
# each (the browser part needs the consumer's Playwright page, NPM_PACKAGE.md section 12).
# Run it after `npm run build`. The package has no dependencies, so no network is needed.
set -e

ROOT="$(pwd)"
TARBALL="$ROOT/$(npm pack --silent | tail -n 1)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"; rm -f "$TARBALL"' EXIT
cd "$WORK"
npm init -y >/dev/null
npm install --ignore-scripts --no-audit --no-fund --offline --loglevel=error \
  "$TARBALL"

cat > esm.mjs <<'JS'
import { defineQa, renderMarkdown, scanText } from "@handijitcom/qa";

const config = defineQa({ app: { name: "Smoke", surface: "web" } });
if (config.viewports.length !== 4 || config.rules.bottomBarMax !== 4) {
  throw new Error("ESM: defineQa's defaults are broken");
}
if (scanText([{ text: "Hesaplar: 1234 TL", where: "p" }]).length !== 2) {
  throw new Error("ESM: scanText is broken");
}
console.log("@handijitcom/qa: ESM OK");
JS

cat > cjs.cjs <<'JS'
const { assertQaPassed, renderMarkdown, scanText } = require("@handijitcom/qa");

const report = {
  product: "Smoke", startedAt: "", finishedAt: "", screens: [], tasks: [], findings: [],
  summary: { critical: 0, high: 0, medium: 0, low: 0, total: 0 }, failOn: "low", exitCode: 0,
};
assertQaPassed(report);
if (!renderMarkdown(report).includes("geçti") || scanText([{ text: "15.12.2026", where: "p" }]).length !== 0) {
  throw new Error("CJS: the report or the scan is broken");
}
console.log("@handijitcom/qa: CJS OK");
JS

node esm.mjs
node cjs.cjs
