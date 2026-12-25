// Accessibility and release-audit regression tests.
// Static checks read index.html / css/style.css; the DOM flow uses jsdom with a stubbed canvas (a simulation,
// NOT a screen-reader or real-device test). jsdom is dev-only: `npm install --no-save jsdom`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startedMatch } from './helpers.mjs';
import { drawUnit } from '../js/render/champion-art.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const css = readFileSync(join(ROOT, 'css/style.css'), 'utf8');

/* ---------------- static: zoom, semantics, focus styles ---------------- */

test('viewport allows pinch-zoom (WCAG 1.4.4); in-game zoom is blocked by touch-action and gesture guards instead', () => {
  const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  assert.ok(!/user-scalable\s*=\s*(no|0)/i.test(viewport), viewport);
  assert.ok(!/maximum-scale\s*=\s*1(\.0)?\b/i.test(viewport), viewport);
  assert.match(viewport, /viewport-fit=cover/, 'notch / safe-area support kept');
  assert.match(css, /body\.playing[^{]*\{[^}]*touch-action:\s*none/, 'zoom/scroll gestures are locked while playing');
  assert.match(readFileSync(join(ROOT, 'js/main.js'), 'utf8'), /gesturestart/);
});

test('markup exposes dialog, live-region and keyboard semantics', () => {
  assert.match(html, /id="overlay-pause"[^>]*role="dialog"[^>]*aria-modal="true"[^>]*aria-labelledby="pause-title"/);
  assert.match(html, /id="pause-title"/);
  assert.match(html, /id="announcer"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(html, /id="verdict"[^>]*role="alert"/);
  assert.match(html, /id="profile-chip"[^>]*role="button"[^>]*tabindex="0"[^>]*aria-label=/);
  assert.match(html, /id="game-canvas"[^>]*role="img"[^>]*aria-label=/);
  for (const k of ['Q 1', 'E 2', 'F 3', 'R 4', 'Space']) assert.ok(html.includes(`aria-keyshortcuts="${k}"`), k);
  assert.match(html, /<html lang="en">/);
  // every button has an accessible name (text content or aria-label)
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const text = m[2].replace(/<[^>]+>/g, '').trim();
    assert.ok(text || /aria-label=/.test(m[1]), `unnamed button: ${m[0].slice(0, 80)}`);
  }
});

test('css has a keyboard focus ring, 16px form text (no iOS focus-zoom) and readable key hints', () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid/);
  assert.match(css, /textarea\s*\{[^}]*font:\s*1rem/);
  const key = css.match(/\.ab \.ab-key\s*\{[^}]*font:\s*700\s*([\d.]+)rem/);
  assert.ok(key && Number(key[1]) >= 0.7, 'ability key hints are at least 0.7rem');
  assert.match(css, /prefers-reduced-motion/);
});

/* ---------------- static: colour contrast ---------------- */

const lum = (hex) => {
  const v = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const cssVar = (name) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))[1];

test('core text colours meet WCAG AA (4.5:1) on the menu and HUD backgrounds', () => {
  const bg = cssVar('bg');
  const panel = cssVar('panel-solid');
  const pairs = [
    ['text', bg], ['text', panel], ['muted', bg], ['muted', panel], ['gold', bg], ['gold', panel],
    ['gold-bright', bg], ['gold-bright', panel], ['teal', bg], ['teal', panel], ['crimson', bg], ['crimson', panel],
  ];
  for (const [fg, back] of pairs) {
    const r = ratio(cssVar(fg), back);
    assert.ok(r >= 4.5, `--${fg} on ${back}: ${r.toFixed(2)}`);
  }
  // primary button: dark text on both ends of the gold gradient; danger text on the panel
  for (const end of ['#f6d27a', '#b98a2c']) assert.ok(ratio('#2a1a04', end) >= 4.5, end);
  assert.ok(ratio('#ffb3c0', panel) >= 4.5);
});

/* ---------------- colour-independent team marker ---------------- */

function recordingCtx() {
  const calls = [];
  const grad = { addColorStop() {} };
  const target = {};
  const ctx = new Proxy(target, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad;
      return (...args) => { calls.push([p, args]); };
    },
    set(t, p, v) { t[p] = v; return true; },
  });
  return { ctx, calls };
}

test('the Hollow Court team ring is dashed while Dawnbound is solid (team is not colour-only)', () => {
  const m = startedMatch('auren');
  const ally = m.units.find((u) => u.team === 0 && !u.isPlayer);
  const foe = m.units.find((u) => u.team === 1);
  const dashes = (u) => {
    const { ctx, calls } = recordingCtx();
    drawUnit(ctx, u, 1, 0);
    return calls.filter(([n, a]) => n === 'setLineDash' && a[0] && a[0].length > 0);
  };
  assert.equal(dashes(ally).length, 0, 'allies: solid ring');
  assert.ok(dashes(foe).length >= 1, 'enemies: dashed ring');
});

/* ---------------- DOM flow (jsdom) ---------------- */

let JSDOM = null;
for (const p of [ROOT, process.env.JSDOM_DIR, '/tmp/pw'].filter(Boolean)) {
  try { ({ JSDOM } = require(require.resolve('jsdom', { paths: [p] }))); break; } catch { /* try next */ }
}

test('keyboard, focus and screen-reader behaviour in the real page (jsdom)', { skip: !JSDOM && 'jsdom not installed' }, async () => {
  const dom = new JSDOM(html.replace(/<script[^>]*><\/script>/g, ''), { url: 'http://localhost/legends/?debug', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  const gradient = { addColorStop() {} };
  window.HTMLCanvasElement.prototype.getContext = function getContext() {
    const canvas = this;
    const store = {};
    return new Proxy(store, {
      get(t, p) {
        if (p === 'canvas') return canvas;
        if (p in t) return t[p];
        if (p === 'createRadialGradient' || p === 'createLinearGradient') return () => gradient;
        return () => undefined;
      },
      set(t, p, v) { t[p] = v; return true; },
    });
  };
  for (const [k, v] of [['clientWidth', 1280], ['clientHeight', 720]]) {
    Object.defineProperty(window.HTMLElement.prototype, k, { get: () => v, configurable: true });
  }
  let raf = null;
  window.requestAnimationFrame = (cb) => { raf = cb; return 1; };
  const patch = { window, document, location: window.location, localStorage: window.localStorage, requestAnimationFrame: window.requestAnimationFrame, devicePixelRatio: 1, HTMLElement: window.HTMLElement };
  for (const [k, v] of Object.entries(patch)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  const origError = console.error;
  const errors = [];
  console.error = (...a) => { errors.push(a.join(' ')); };

  try {
    await import(pathToFileURL(join(ROOT, 'js/main.js')).href);
    const game = window.__eternalRealm;
    assert.ok(game);
    let clock = 1000;
    const frames = (n) => { for (let i = 0; i < n; i++) { clock += 1000 / 60; raf(clock); } };
    const click = (sel) => document.querySelector(sel).dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const key = (code, extra = {}) => window.dispatchEvent(new window.KeyboardEvent('keydown', { code, key: extra.key || code, bubbles: true, cancelable: true, ...extra }));
    const active = () => [...document.querySelectorAll('.screen.active')].map((s) => s.id);
    frames(3);

    // profile chip works from the keyboard (Enter and Space)
    const chip = document.getElementById('profile-chip');
    chip.focus();
    chip.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    assert.deepEqual(active(), ['screen-profile'], 'Enter opens the profile');
    assert.equal(document.activeElement.tagName, 'H2', 'focus moved to the new screen heading');
    click('[data-action="back-title"]');
    chip.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    assert.deepEqual(active(), ['screen-profile'], 'Space opens the profile');
    click('[data-action="back-title"]');

    // focus follows navigation
    click('[data-action="play"]');
    assert.equal(document.activeElement.textContent, 'Choose a Realm');

    // selected state is exposed beyond colour
    const cards = [...document.querySelectorAll('#realm-grid .realm-card')];
    assert.equal(cards.filter((c) => c.getAttribute('aria-pressed') === 'true').length, 1);
    click('[data-realm="ironhold"]');
    const pressed = [...document.querySelectorAll('#realm-grid .realm-card[aria-pressed="true"]')];
    assert.equal(pressed.length, 1);
    assert.equal(pressed[0].dataset.realm, 'ironhold');

    click('[data-action="to-select"]');
    click('[data-champ="dunmar"]');
    assert.equal(document.querySelector('#roster [aria-pressed="true"]').dataset.champ, 'dunmar');
    click('[data-diff="legend"]');
    assert.equal(document.querySelector('#difficulty-picker [aria-pressed="true"]').dataset.diff, 'legend');
    click('[data-action="to-intro"]');
    click('[data-action="start-match"]');
    assert.ok(document.activeElement === document.body, 'no menu button keeps focus once the match starts');
    frames(400);

    // ability buttons announce readiness and recharge state
    const q = document.querySelector('[data-slot="a1"]');
    assert.match(q.getAttribute('aria-label'), /ready$/);
    key('KeyQ');
    frames(5);
    assert.match(q.getAttribute('aria-label'), /recharging, \d+ seconds$/);
    assert.equal(q.getAttribute('aria-disabled'), 'true');

    // pause: Esc opens the dialog with focus on Resume ...
    key('Escape');
    assert.equal(game.mode, 'paused');
    const pause = document.getElementById('overlay-pause');
    assert.equal(document.activeElement.dataset.action, 'resume', 'focus moves into the pause dialog');
    // ... Tab is trapped inside it ...
    const buttons = [...pause.querySelectorAll('button')];
    buttons[buttons.length - 1].focus();
    key('Tab', { key: 'Tab' });
    assert.equal(document.activeElement, buttons[0], 'Tab wraps to the first button');
    key('Tab', { key: 'Tab', shiftKey: true });
    assert.equal(document.activeElement, buttons[buttons.length - 1], 'Shift+Tab wraps to the last button');
    // ... and Esc resumes (regression: the input manager is disabled while paused, so Esc used to do nothing)
    const t0 = game.match.time;
    key('Escape');
    assert.equal(game.mode, 'playing', 'Esc resumes');
    assert.ok(pause.classList.contains('hidden'));
    assert.ok(document.activeElement === document.body, 'focus released after resuming');
    frames(10);
    assert.ok(game.match.time > t0);

    // P toggles as well
    key('KeyP');
    assert.equal(game.mode, 'paused');
    key('KeyP');
    assert.equal(game.mode, 'playing', 'P resumes');
    // a held key (auto-repeat) must not flip-flop the pause state
    key('Escape');
    key('Escape', { repeat: true });
    assert.equal(game.mode, 'paused');
    // restarting from the pause menu must leave pause fully working in the new match
    click('[data-action="restart"]');
    assert.equal(game.mode, 'playing');
    assert.ok(pause.classList.contains('hidden'));
    frames(5);
    key('Escape');
    assert.equal(game.mode, 'paused', 'pause works after a restart');
    key('Escape');
    assert.equal(game.mode, 'playing', 'and resumes again');
    key('Escape');
    click('[data-action="forfeit"]');
    assert.deepEqual(active(), ['screen-results']);
    assert.equal(document.activeElement.tagName, 'H2', 'results heading receives focus');
    // outside a match, Esc / P must not be swallowed (typing "p" in the profile-name field must keep working)
    click('[data-action="back-title"]');
    for (const code of ['KeyP', 'Escape']) {
      const ev = new window.KeyboardEvent('keydown', { code, key: code === 'KeyP' ? 'p' : 'Escape', bubbles: true, cancelable: true });
      window.dispatchEvent(ev);
      assert.equal(ev.defaultPrevented, false, `${code} is left alone in menus`);
    }
    assert.equal(game.mode, 'menu');
    assert.deepEqual(errors, [], 'no console errors');
  } finally {
    console.error = origError;
  }
});
