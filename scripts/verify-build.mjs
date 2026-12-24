// Checks the built entry: it imports nothing but Node's own modules (the package has no
// dependencies; Playwright is reached through the page the consumer passes), the ES module and
// CommonJS export the same names and every path package.json promises exists. (The probes' self-containment is a unit
// test, and the fixture run drives the built file in a real browser.)
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const failures = [];
const fail = (message) => failures.push(message);

const IMPORT_PATTERN = /^import\s[\s\S]*?from\s+["']([^"']+)["'];?$/gm;
const REQUIRE_PATTERN = /require\(["']([^"']+)["']\)/g;

const esm = readFileSync("build/index.mjs", "utf8");
const cjs = readFileSync("build/index.cjs", "utf8");
const specifiers = new Set([
  ...[...esm.matchAll(IMPORT_PATTERN)].map((match) => match[1]),
  ...[...cjs.matchAll(REQUIRE_PATTERN)].map((match) => match[1]),
]);
for (const specifier of specifiers) {
  if (!specifier.startsWith("node:")) {
    fail(
      `build/index: imports "${specifier}", which its consumers may not have`
    );
  }
}

const require = createRequire(import.meta.url);
const esmNames = Object.keys(
  await import(pathToFileURL("build/index.mjs").href)
).sort();
const cjsNames = Object.keys(require("../build/index.cjs")).sort();
if (JSON.stringify(esmNames) !== JSON.stringify(cjsNames)) {
  fail(
    `build/index: ES module exports [${esmNames}] but CommonJS exports [${cjsNames}]`
  );
}

const manifest = JSON.parse(readFileSync("package.json", "utf8"));
// QA_LAUNCH_ARGS names the quiet start by its place beside the entry.
const promised = new Set([
  manifest.main,
  manifest.module,
  manifest.types,
  "./build/quiet.cjs",
]);
const collect = (target) => {
  if (typeof target === "string") promised.add(target);
  else if (target !== null && typeof target === "object") {
    Object.values(target).forEach(collect);
  }
};
collect(manifest.exports);
for (const path of promised) {
  if (!existsSync(path))
    fail(`package.json promises ${path}, which the build lacks`);
}

if (failures.length > 0) {
  for (const message of failures) console.error(`verify-build: ${message}`);
  process.exit(1);
}
console.log(
  `verify-build: ${esmNames.length} exports, Node imports only, ${promised.size} promised paths OK`
);
