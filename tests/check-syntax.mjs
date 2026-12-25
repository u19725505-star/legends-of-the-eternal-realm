// `npm run check`: syntax-checks every JavaScript file and imports every game module headlessly.
// Modules that need a DOM (main.js) are only syntax-checked; they are exercised by tests/dom.test.mjs.
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d, out = []) => {
  for (const n of readdirSync(d)) {
    if (n === 'node_modules') continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.m?js$/.test(n)) out.push(p);
  }
  return out;
};

let failed = 0;
for (const f of [...walk(join(ROOT, 'js')), ...walk(join(ROOT, 'tests'))]) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) { failed++; console.error(`SYNTAX ERROR ${relative(ROOT, f)}\n${e.stderr}`); }
}
const headless = ['core/util', 'core/storage', 'data/champions', 'data/realms', 'data/lore', 'data/progression-data', 'data/tutorial', 'game/arena', 'game/combat', 'game/abilities', 'game/ai', 'game/match', 'game/realm-mechanics', 'systems/progression'];
for (const m of headless) {
  try { await import(pathToFileURL(join(ROOT, 'js', `${m}.js`)).href); } catch (e) { failed++; console.error(`IMPORT ERROR js/${m}.js: ${e.message}`); }
}
console.log(failed ? `${failed} problem(s)` : 'All files parse and all headless modules import.');
process.exit(failed ? 1 : 0);
