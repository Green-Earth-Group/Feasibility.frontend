#!/usr/bin/env node
/**
 * The original templates keep some of their CSS in inline <style> blocks. This app's CSP allows no inline style,
 * so each block is copied byte for byte into public/static/css/inline/<template>-<n>.css, and the page links it
 * where the block stood, keeping the cascade. Run again when the backend's templates change:
 *   node scripts/extract-inline-styles.mjs ../feasibility-earth-app/templates sidebar.html user_menu.html …
 * (paths relative to the templates folder; components/ included).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const [dir, ...names] = process.argv.slice(2);
if (!dir || !names.length) {
  console.error("usage: extract-inline-styles.mjs <templates dir> <template> …");
  process.exit(1);
}
const out = join(process.cwd(), "public/static/css/inline");
mkdirSync(out, { recursive: true });
for (const name of names) {
  const html = readFileSync(join(dir, name), "utf8");
  const blocks = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  blocks.forEach((css, i) => {
    const file = `${basename(name, ".html")}-${i + 1}.css`;
    writeFileSync(join(out, file), `/* From templates/${name}, inline <style> block ${i + 1}, unchanged. */\n${css}`);
    console.log(`${file}: ${css.length} bytes`);
  });
}
