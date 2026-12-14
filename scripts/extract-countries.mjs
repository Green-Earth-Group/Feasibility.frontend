#!/usr/bin/env node
/**
 * The country list of the original forms (feasibility-earth-app/static/js/countries.js: name, ISO code, dial code),
 * as JSON for this app. Run again when that file changes:
 *   node scripts/extract-countries.mjs ../feasibility-earth-app/static/js/countries.js
 */
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";

const src = process.argv[2];
if (!src) {
  console.error("usage: extract-countries.mjs <countries.js>");
  process.exit(1);
}
const window = {};
vm.runInNewContext(readFileSync(src, "utf8"), { window });
const out = "src/components/projects/countries.json";
writeFileSync(out, JSON.stringify(window.COUNTRIES) + "\n");
console.log(`${out}: ${window.COUNTRIES.length} countries`);
