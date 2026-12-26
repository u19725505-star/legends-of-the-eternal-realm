// Static consistency checks: module imports, HTML ids, handlers and portable static-host paths.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

const jsFiles = walk(join(ROOT, 'js')).filter((f) => f.endsWith('.js'));

test('every relative import in js/ resolves to an existing file (case-sensitive)', () => {
  const re = /(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const file of jsFiles) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(re)) {
      const spec = m[1] || m[2];
      const target = resolve(dirname(file), spec);
      assert.ok(existsSync(target), `${relative(ROOT, file)} imports missing ${spec}`);
      assert.ok(spec.endsWith('.js'), `${relative(ROOT, file)} import ${spec} must include the .js extension for browsers`);
    }
  }
});

test('index.html only references local assets by portable relative paths that exist', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((r) => !r.startsWith('#') && !r.startsWith('http'));
  assert.ok(refs.length >= 3);
  for (const r of refs) {
    assert.ok(!r.startsWith('/'), `${r} must be relative for static hosting at any base path`);
    assert.ok(existsSync(join(ROOT, r)), `missing ${r}`);
  }
  assert.ok(!/https?:\/\/(?!github\.com)/.test(html.replace(/<meta[^>]*>/g, '')), 'no third-party hosts');
});

test('no external network dependencies in source (CDNs, fonts, analytics)', () => {
  for (const file of [...jsFiles, join(ROOT, 'css/style.css'), join(ROOT, 'index.html')]) {
    const src = readFileSync(file, 'utf8');
    assert.ok(!/(cdn\.|googleapis|jsdelivr|unpkg|cloudflare|analytics|fetch\(|XMLHttpRequest)/i.test(src), `${relative(ROOT, file)} references an external resource`);
  }
});

test('every el("id") lookup in JS has a matching id in index.html', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  // ids created dynamically by templates in ui.js
  ids.add('name-input');
  const missing = [];
  for (const file of jsFiles) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/\bel\(\s*['"]([\w-]+)['"]\s*\)/g)) if (!ids.has(m[1])) missing.push(`${relative(ROOT, file)}: ${m[1]}`);
    for (const m of src.matchAll(/getElementById\(\s*['"]([\w-]+)['"]\s*\)/g)) if (!ids.has(m[1])) missing.push(`${relative(ROOT, file)}: ${m[1]}`);
  }
  for (const s of ['title', 'realms', 'select', 'intro', 'codex', 'profile', 'howto', 'settings', 'results']) assert.ok(ids.has(`screen-${s}`), `screen-${s}`);
  assert.deepEqual(missing, []);
});

test('every data-action used in markup/templates has a handler in main.js', () => {
  const main = read('js/main.js');
  const handlers = new Set([...main.matchAll(/^\s{6}'?([\w-]+)'?:\s*(?:\(|\(t\)|\(\) =>)/gm)].map((m) => m[1]));
  const used = new Set();
  for (const file of [join(ROOT, 'index.html'), ...jsFiles]) {
    for (const m of readFileSync(file, 'utf8').matchAll(/data-action="([\w-]+)"/g)) used.add(m[1]);
  }
  for (const m of read('js/ui/ui.js').matchAll(/dataset\.action = '([\w-]+)'/g)) used.add(m[1]);
  assert.ok(used.size >= 15);
  for (const a of used) assert.ok(handlers.has(a), `no handler for data-action="${a}"`);
});

test('required documentation and Render deployment files exist', () => {
  for (const f of ['README.md', 'LICENSE', 'docs/GAME_DESIGN.md', 'docs/TECHNICAL_ARCHITECTURE.md', 'docs/TEST_PLAN.md', 'docs/CHAMPION_ROSTER.md', '.github/workflows/render-ci.yml', 'render.yaml']) {
    assert.ok(existsSync(join(ROOT, f)), `${f} missing`);
  }
  const wf = read('.github/workflows/render-ci.yml');
  assert.match(wf, /npm test/, 'CI runs the test-suite');
  assert.match(wf, /verify-render/, 'CI verifies the Render deployment');
  assert.match(wf, /legends-of-the-eternal-realm-qyhy\.onrender\.com/, 'CI targets the public Render site');
  assert.doesNotMatch(wf, /deploy-pages|upload-pages-artifact|github\.io/, 'GitHub Pages is not a publishing destination');
  assert.ok(existsSync(join(ROOT, 'tests/tools/verify-live.mjs')));
});

test('page zoom stays available in menus (accessibility); CSS and gesture guards lock scrolling/zoom only during play', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /user-scalable=no/);
  assert.match(read('js/main.js'), /gesturestart/);
  const css = read('css/style.css');
  assert.match(css, /body\.playing[^\{]*\{[^}]*user-select:\s*none/);
  assert.match(css, /#touch-layer[^\{]*\{[^}]*touch-action:\s*none/);
});

test('responsive layout: breakpoints for tablets, phones and short landscape screens, touch layout and safe areas', () => {
  const css = read('css/style.css');
  assert.match(css, /@media \(max-width: 860px\)/, 'tablet / narrow breakpoint');
  assert.match(css, /@media \(max-width: 560px\)/, 'phone breakpoint');
  assert.match(css, /@media \(max-height: 520px\)/, 'short landscape (phone) breakpoint');
  assert.match(css, /body\.touch #abilities/, 'thumb-friendly ability cluster for touch');
  assert.match(css, /env\(safe-area-inset-top/, 'notch / safe areas');
  assert.match(css, /\.realm-layout/, 'realm select layout');
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /\.btn\.small \{[^}]*min-height: 40px/);
  assert.match(css, /body\.touch \.ab \{[^}]*width: 76px/);
  assert.match(read('index.html'), /viewport-fit=cover/);
});

test('every realm and champion is reachable from the interface data (no placeholder or locked entries)', () => {
  const ui = read('js/ui/ui.js');
  assert.ok(!/Awakening soon|Awakening Soon|lock-badge|future-card/.test(ui), 'no placeholder content in the UI');
  assert.ok(!/FUTURE_CHAMPIONS/.test(read('js/data/champions.js')));
  for (const f of walk(join(ROOT, 'js')).filter((x) => x.endsWith('.js'))) {
    assert.ok(!/TODO|FIXME|lorem ipsum/i.test(readFileSync(f, 'utf8')), `${relative(ROOT, f)} has a placeholder marker`);
  }
});
