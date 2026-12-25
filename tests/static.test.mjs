// Static consistency checks: module imports, HTML ids, handlers and GitHub Pages-friendly relative paths.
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
  const re = /(?:import|export)[^'"]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g;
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

test('index.html only references local assets by relative paths that exist', () => {
  const html = read('index.html');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((r) => !r.startsWith('#') && !r.startsWith('http'));
  assert.ok(refs.length >= 3);
  for (const r of refs) {
    assert.ok(!r.startsWith('/'), `${r} must be relative (GitHub Pages project site)`);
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
  // screens are looked up via template strings
  for (const s of ['title', 'select', 'intro', 'codex', 'profile', 'howto', 'results']) assert.ok(ids.has(`screen-${s}`), `screen-${s}`);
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

test('required documentation and deployment files exist', () => {
  for (const f of ['README.md', 'docs/GAME_DESIGN.md', 'docs/TECHNICAL_ARCHITECTURE.md', 'docs/TEST_PLAN.md', 'docs/CHAMPION_ROSTER.md', '.github/workflows/pages.yml', '.nojekyll']) {
    assert.ok(existsSync(join(ROOT, f)), `${f} missing`);
  }
  const wf = read('.github/workflows/pages.yml');
  assert.match(wf, /actions\/deploy-pages/);
  assert.match(wf, /upload-pages-artifact/);
});

test('viewport blocks accidental zoom and CSS locks scrolling only during play', () => {
  const html = read('index.html');
  assert.match(html, /user-scalable=no/);
  const css = read('css/style.css');
  assert.match(css, /body\.playing[^{]*\{[^}]*user-select:\s*none/);
  assert.match(css, /#touch-layer[^{]*\{[^}]*touch-action:\s*none/);
});
