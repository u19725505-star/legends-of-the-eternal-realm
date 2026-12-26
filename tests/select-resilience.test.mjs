// Regression: the realm and champion screens must open and be usable even when a canvas drawing fails
// (a thrown portrait draw used to leave the champion screen blank / never shown).
// Runs the real index.html + js/main.js in jsdom with a stubbed canvas (skipped when jsdom is unavailable).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

let JSDOM = null;
for (const p of [ROOT, process.env.JSDOM_DIR, '/tmp/pw'].filter(Boolean)) {
  try { ({ JSDOM } = require(require.resolve('jsdom', { paths: [p] }))); break; } catch { /* try next */ }
}

test('champion screen stays usable when portrait drawing throws (jsdom)', { skip: !JSDOM && 'jsdom not installed' }, async () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/legends/?debug', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;

  let failDrawing = false;
  const gradient = { addColorStop() {} };
  window.HTMLCanvasElement.prototype.getContext = function getContext() {
    const canvas = this;
    const store = {};
    return new Proxy(store, {
      get(t, p) {
        if (p === 'canvas') return canvas;
        if (p in t) return t[p];
        if (p === 'ellipse' && failDrawing) return () => { throw new Error('simulated canvas failure'); };
        if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => gradient;
        return () => undefined;
      },
      set(t, p, v) { t[p] = v; return true; },
    });
  };
  for (const [k, v] of [['clientWidth', 1280], ['clientHeight', 720]]) {
    Object.defineProperty(window.HTMLElement.prototype, k, { get: () => v, configurable: true });
  }
  const patch = {
    window, document, location: window.location, localStorage: window.localStorage,
    requestAnimationFrame: () => 1, devicePixelRatio: 1, HTMLElement: window.HTMLElement,
  };
  window.requestAnimationFrame = patch.requestAnimationFrame;
  for (const [k, v] of Object.entries(patch)) {
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  }
  const origError = console.error;
  const logged = [];
  console.error = (...a) => { logged.push(a.join(' ')); };

  try {
    await import(pathToFileURL(join(ROOT, 'js/main.js')).href);
    const game = window.__eternalRealm;
    assert.ok(game, 'game booted');
    const click = (sel) => {
      const el = document.querySelector(sel);
      assert.ok(el, `element ${sel}`);
      el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    };
    const active = () => [...document.querySelectorAll('.screen.active')].map((s) => s.id);

    click('[data-action="play"]');
    failDrawing = true;
    click('[data-action="to-select"]');

    assert.deepEqual(active(), ['screen-select'], 'champion screen opens');
    assert.equal(document.querySelectorAll('#roster .champ-card').length, 7, 'all seven champion cards exist');
    assert.match(document.getElementById('champ-detail').textContent, /Auren — Dawnwarden/, 'details are filled in');
    assert.ok(document.querySelectorAll('#difficulty-picker .diff-btn').length === 3, 'difficulty buttons exist');
    assert.ok(logged.some((l) => /Portrait for \w+ failed/.test(l)), 'the failure is logged, not swallowed silently');

    click('[data-champ="zephyra"]');
    assert.equal(game.selection.champ, 'zephyra', 'a champion can still be chosen');
    click('[data-action="to-intro"]');
    assert.deepEqual(active(), ['screen-intro'], 'Continue still leads to the arena intro');
  } finally {
    console.error = origError;
  }
});
