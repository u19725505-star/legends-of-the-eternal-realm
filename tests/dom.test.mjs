// DOM smoke test: loads the real index.html + js/main.js inside jsdom (canvas stubbed) and drives the
// title -> select -> intro -> match -> results flow, keyboard, touch, pause and persistence.
// jsdom is a dev-only tool: `npm install --no-save jsdom` (the test is skipped when it is unavailable).
// NOTE: this simulates a browser; it is NOT a substitute for testing on real devices.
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

test('browser flow: title -> select -> match -> results (jsdom)', { skip: !JSDOM && 'jsdom not installed' }, async () => {
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/legends/?debug', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;

  // ---- canvas stub ------------------------------------------------------------------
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

  // ---- expose browser globals to the ES modules ------------------------------------------
  let raf = null;
  const patch = {
    window, document, location: window.location, localStorage: window.localStorage,
    requestAnimationFrame: (cb) => { raf = cb; return 1; },
    devicePixelRatio: 1, HTMLElement: window.HTMLElement,
  };
  window.requestAnimationFrame = patch.requestAnimationFrame;
  for (const [k, v] of Object.entries(patch)) {
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  }
  const errors = [];
  const origError = console.error;
  console.error = (...a) => { errors.push(a.join(' ')); };

  try {
    await import(pathToFileURL(join(ROOT, 'js/main.js')).href);
    const game = window.__eternalRealm;
    assert.ok(game, 'game booted (debug hook present)');

    let clock = 1000;
    const frames = (n) => { for (let i = 0; i < n; i++) { clock += 1000 / 60; raf(clock); } };
    const click = (sel) => {
      const el = document.querySelector(sel);
      assert.ok(el, `element ${sel}`);
      el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    };
    const key = (code, type = 'keydown') => window.dispatchEvent(new window.KeyboardEvent(type, { code, bubbles: true }));
    const pointer = (el, type, extra = {}) => {
      const e = new window.Event(type, { bubbles: true, cancelable: true });
      Object.assign(e, { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 400, button: 0 }, extra);
      el.dispatchEvent(e);
    };
    const active = () => [...document.querySelectorAll('.screen.active')].map((s) => s.id);

    // ---- title ----
    frames(3);
    assert.deepEqual(active(), ['screen-title']);
    assert.equal(document.getElementById('chip-name').textContent, 'Awakened One');

    assert.match(document.getElementById('btn-tutorial').textContent, /Start here/, 'tutorial is suggested to new players');

    // ---- realm select ----
    click('[data-action="play"]');
    assert.deepEqual(active(), ['screen-realms']);
    assert.equal(document.querySelectorAll('#realm-grid .realm-card').length, 7, 'seven realms offered');
    assert.match(document.getElementById('realm-grid').textContent, /Ironhold Deeps/);
    assert.ok(!document.querySelector('.locked, .lock-badge'), 'nothing is shown as locked');
    click('[data-realm="stillwater"]');
    assert.equal(game.selection.realm, 'stillwater');
    assert.match(document.getElementById('realm-detail').textContent, /Tidal Currents/);

    // ---- champion select ----
    click('[data-action="to-select"]');
    assert.deepEqual(active(), ['screen-select']);
    assert.equal(document.querySelectorAll('#roster .champ-card').length, 7, 'seven playable champions');
    assert.ok(!document.querySelector('#roster .locked, #roster .lock-badge'), 'no locked or "awakening soon" champions');
    for (const id of ['auren', 'nyriel', 'thorne', 'sorrel', 'zephyra', 'ilyra', 'dunmar']) {
      click(`[data-champ="${id}"]`);
      assert.equal(game.selection.champ, id, `${id} selectable`);
    }
    assert.match(document.getElementById('champ-detail').textContent, /Tempered Plate/, 'Dunmar passive shown');
    click('[data-champ="nyriel"]');
    assert.match(document.getElementById('champ-detail').textContent, /Moonlit Edge/);
    assert.match(document.getElementById('champ-detail').textContent, /Eclipse Barrage/);
    click('[data-diff="initiate"]');
    assert.equal(game.selection.difficulty, 'initiate');
    click('[data-action="to-intro"]');
    assert.deepEqual(active(), ['screen-intro']);
    assert.match(document.getElementById('intro-arena').textContent, /Hymn Reef/);
    assert.match(document.getElementById('intro-story').textContent, /Relic/);
    assert.match(document.getElementById('intro-objectives').textContent, /Tidal Currents/);

    // ---- match starts ----
    click('[data-action="start-match"]');
    assert.deepEqual(active(), []);
    assert.ok(document.body.classList.contains('playing'));
    assert.ok(!document.getElementById('hud').classList.contains('hidden'));
    assert.equal(game.match.player.champId, 'nyriel');
    assert.equal(game.match.difficultyId, 'initiate');
    assert.equal(game.match.realmId, 'stillwater');
    assert.equal(game.renderer.arena.id, 'hymnreef', 'renderer switched to the realm arena');
    assert.match(document.getElementById('realm-label').textContent, /Stillwater Deep/);
    frames(240); // countdown (3.5s) completes
    assert.equal(game.match.state, 'running');
    assert.notEqual(document.querySelector('.ab-a1 .ab-icon').textContent, '', 'ability icons populated');
    assert.match(document.getElementById('timer').textContent, /^\d:\d\d$/);

    // ---- keyboard: move + cast ----
    const p = game.match.player;
    const x0 = p.x;
    key('KeyD');
    frames(30);
    key('KeyD', 'keyup');
    assert.ok(p.x > x0 + 50, `player moved with D key (${Math.round(p.x - x0)})`);
    key('KeyQ');
    frames(2);
    assert.ok(p.cd.a1 > 0, 'Q cast crescent throw, cooldown running');
    frames(30);
    assert.match(document.querySelector('.ab-a1 .cd-text').textContent, /\d/, 'cooldown text displayed');

    // ---- mouse: clicks on the left half (where the invisible touch layer sits) must still attack ----
    const layerEl = document.getElementById('touch-layer');
    pointer(layerEl, 'pointermove', { pointerType: 'mouse', clientX: 900, clientY: 300 });
    pointer(layerEl, 'pointerdown', { pointerType: 'mouse', clientX: 300, clientY: 300 });
    assert.equal(game.input.mouse.down, true, 'mouse press reaches the input manager through the touch layer');
    assert.equal(game.input.mouse.active, true);
    pointer(layerEl, 'pointerup', { pointerType: 'mouse' });
    assert.equal(game.input.mouse.down, false);
    pointer(document.querySelector('.ab-a2'), 'pointerdown', { pointerType: 'mouse', pointerId: 21 });
    assert.equal(game.input.mouse.down, false, 'clicking a HUD button does not also trigger a mouse attack');
    pointer(document.querySelector('.ab-a2'), 'pointerup', { pointerType: 'mouse', pointerId: 21 });

    // ---- touch: joystick + ability button ----
    const layer = document.getElementById('touch-layer');
    pointer(layer, 'pointerdown', { pointerId: 7, clientX: 200, clientY: 500 });
    assert.ok(document.getElementById('joystick').classList.contains('active'), 'joystick shown');
    pointer(layer, 'pointermove', { pointerId: 7, clientX: 200, clientY: 440 });
    const y0 = p.y;
    frames(30);
    assert.ok(p.y < y0 - 30, 'joystick moved the player up');
    pointer(layer, 'pointerup', { pointerId: 7 });
    assert.ok(!document.getElementById('joystick').classList.contains('active'));
    assert.ok(document.body.classList.contains('touch'), 'touch layout enabled after touch input');
    const a3 = document.querySelector('.ab-a3');
    pointer(a3, 'pointerdown', { pointerId: 9 });
    pointer(a3, 'pointerup', { pointerId: 9 });
    frames(2);
    assert.ok(p.cd.a3 > 0, 'touch tap cast the 3rd ability');
    const atk = document.getElementById('btn-basic');
    pointer(atk, 'pointerdown', { pointerId: 11 });
    frames(20);
    pointer(atk, 'pointerup', { pointerId: 11 });
    assert.ok(game.input.attackHeld === false);

    // ---- pause ----
    key('Escape');
    assert.equal(game.mode, 'paused');
    assert.ok(!document.getElementById('overlay-pause').classList.contains('hidden'));
    const t0 = game.match.time;
    frames(60);
    assert.equal(game.match.time, t0, 'simulation frozen while paused');
    click('[data-action="resume"]');
    assert.equal(game.mode, 'playing');
    frames(10);
    assert.ok(game.match.time > t0);

    // ---- force a win through the Relic objective (no kills needed) ----
    const m = game.match;
    for (const u of m.units) {
      if (u.isPlayer) continue;
      u.ai = null;
      const s = m.arena.spawns[u.team][u.spawnIndex];
      u.x = s.x; u.y = s.y;
    }
    p.x = 0; p.y = 0;
    p.hp = p.maxHp;
    m.relic.progress[0] = 97;
    frames(120);
    assert.equal(m.state, 'ended');
    assert.equal(m.result.won, true);
    assert.equal(m.result.reason, 'relic');
    assert.ok(!document.getElementById('verdict').classList.contains('hidden'), 'verdict banner shown');
    assert.match(document.getElementById('verdict').textContent, /Victory/);
    frames(150);
    assert.deepEqual(active(), ['screen-results']);
    const results = document.getElementById('results-body').textContent;
    assert.match(results, /Victory/);
    assert.match(results, /Scoreboard/);
    assert.match(results, /XP/);

    // ---- persistence ----
    const saved = JSON.parse(window.localStorage.getItem('eternalrealm.save'));
    assert.equal(saved.version, 2);
    assert.equal(saved.realms.stillwater.matches, 1);
    assert.equal(saved.realms.stillwater.wins, 1);
    assert.ok(saved.codex.realms.stillwater, 'realm chronicle discovered');
    assert.equal(saved.history[0].realm, 'stillwater');
    assert.equal(saved.stats.matches, 1);
    assert.equal(saved.stats.wins, 1);
    assert.ok(saved.profile.xp > 0);
    assert.ok(saved.mastery.nyriel.matches === 1);
    assert.ok(saved.settings.lastChampion === 'nyriel');
    assert.equal(saved.settings.lastRealm, 'stillwater');

    // ---- other screens render without errors ----
    click('[data-action="back-title"]');
    assert.deepEqual(active(), ['screen-title']);
    click('[data-action="profile"]');
    assert.match(document.getElementById('profile-body').textContent, /Achievements/);
    assert.match(document.getElementById('profile-body').textContent, /Daily Challenges/);
    click('[data-action="equip"]:not([disabled])');
    click('[data-action="back-title"]');
    click('[data-action="codex"]');
    assert.match(document.getElementById('codex-body').textContent, /Seven Realms/);
    click('[data-tab="realms"]');
    assert.match(document.getElementById('codex-body').textContent, /tides sing back/, 'visited realm chronicle unlocked');
    assert.match(document.getElementById('codex-body').textContent, /Chronicle sealed/, 'unvisited realms stay sealed');
    click('[data-tab="champions"]');
    for (const n of ['Sorrel', 'Zephyra', 'Ilyra', 'Dunmar']) assert.match(document.getElementById('codex-body').textContent, new RegExp(n));
    assert.ok(!/Awakening Soon|Not Yet Playable/i.test(document.getElementById('codex-body').textContent));
    click('[data-tab="factions"]');
    assert.match(document.getElementById('codex-body').textContent, /Ironhold Bastion/);
    click('[data-action="back-title"]');
    click('[data-action="howto"]');
    assert.deepEqual(active(), ['screen-howto']);
    click('[data-action="back-title"]');
    click('[data-action="toggle-sound"]');
    assert.equal(game.audio.muted, true);
    assert.match(document.getElementById('btn-sound').textContent, /Off/);
    click('[data-action="toggle-sound"]');
    assert.equal(game.audio.muted, false);

    // ---- settings: sliders, quality, export / import / reset ----
    click('[data-action="settings"]');
    assert.deepEqual(active(), ['screen-settings']);
    const setRange = (id, v) => { const r = document.getElementById(id); r.value = String(v); r.dispatchEvent(new window.Event('input', { bubbles: true })); };
    setRange('set-volume', 30); setRange('set-sfx', 55); setRange('set-ambient', 20);
    assert.ok(Math.abs(game.audio.volume - 0.3) < 1e-9 && Math.abs(game.audio.sfxVolume - 0.55) < 1e-9 && Math.abs(game.audio.ambientVolume - 0.2) < 1e-9);
    assert.equal(game.prog.settings.volume, 0.3);
    click('[data-quality="low"]');
    assert.equal(game.renderer.lowQuality, true);
    assert.ok(document.querySelector('[data-quality="low"]').classList.contains('selected'));
    click('[data-shake="off"]');
    assert.equal(game.fx.shakeEnabled, false);
    click('[data-action="export-save"]');
    const exported = JSON.parse(document.getElementById('save-text').value);
    assert.equal(exported.stats.matches, 1);
    assert.equal(exported.settings.sfxVolume, 0.55);
    document.getElementById('save-text').value = '{ not json';
    click('[data-action="import-save"]');
    assert.match(document.getElementById('save-msg').textContent, /Could not import/);
    assert.equal(game.prog.data.stats.matches, 1, 'bad import leaves the save untouched');
    exported.profile.name = 'Imported Hero';
    document.getElementById('save-text').value = JSON.stringify(exported);
    click('[data-action="import-save"]');
    assert.match(document.getElementById('save-msg').textContent, /imported successfully/);
    assert.equal(game.prog.profile.name, 'Imported Hero');
    assert.equal(document.getElementById('chip-name').textContent, 'Imported Hero', 'title badge refreshed by the import');
    window.confirm = () => true;
    click('[data-action="reset-progress"]');
    assert.equal(game.prog.data.stats.matches, 0, 'reset clears progress');
    click('[data-action="back-title"]');
    assert.equal(document.getElementById('chip-name').textContent, 'Awakened One');

    // ---- forfeit path & restart ----
    click('[data-action="play"]');
    click('[data-action="to-select"]');
    click('[data-champ="dunmar"]');
    click('[data-action="to-intro"]');
    click('[data-action="start-match"]');
    frames(300);
    key('Escape');
    click('[data-action="forfeit"]');
    assert.deepEqual(active(), ['screen-results']);
    assert.match(document.getElementById('results-body').textContent, /Defeat/);
    click('[data-action="play-again"]');
    assert.ok(document.body.classList.contains('playing'));
    assert.equal(game.match.player.champId, 'dunmar');
    frames(30);

    // ---- tutorial: guided first match ----
    key('Escape');
    click('[data-action="forfeit"]');
    click('[data-action="back-title"]');
    click('[data-action="tutorial"]');
    assert.deepEqual(active(), ['screen-intro']);
    assert.match(document.getElementById('intro-mode').textContent, /Training/);
    click('[data-action="start-match"]');
    const tm = game.match;
    assert.equal(tm.player.champId, 'auren');
    assert.equal(tm.difficultyId, 'initiate');
    assert.equal(tm.realmId, 'dawnspire');
    assert.ok(game.tutorial, 'tutorial tracker running');
    assert.ok(!document.getElementById('tutorial-hint').classList.contains('hidden'));
    frames(240);
    for (const u of tm.units) if (!u.isPlayer && u.team === 1) { u.ai = null; u.x = 900; u.y = 500; }
    for (const u of tm.units) if (!u.isPlayer && u.team === 0) { u.ai = null; u.x = -900; u.y = -500; }
    const tp = tm.player;
    const stepTitle = () => document.getElementById('tutorial-title').textContent;
    assert.equal(stepTitle(), 'Move');
    tp.x = -500; frames(2);
    assert.equal(stepTitle(), 'Find the Relic');
    tp.x = 0; tp.y = 0; frames(2);
    assert.equal(stepTitle(), 'Attune the Relic');
    tm.relic.progress[0] = 20; frames(2);
    assert.equal(stepTitle(), 'Attack');
    key('Space'); frames(240); key('Space', 'keyup');
    assert.equal(stepTitle(), 'Use an ability');
    key('KeyQ'); frames(3); key('KeyE'); frames(30); // let the shield-bash dash finish
    assert.equal(stepTitle(), 'Unleash your ultimate');
    key('KeyR'); frames(3);
    assert.equal(stepTitle(), 'Win by the Relic');
    frames(60 * 9);
    assert.ok(document.getElementById('tutorial-hint').classList.contains('hidden'), 'hint hidden after the last step');
    assert.equal(game.prog.settings.tutorialDone, true);
    assert.equal(game.tutorial, null);
    key('Escape');
    click('[data-action="forfeit"]');
    click('[data-action="back-title"]');
    assert.equal(document.getElementById('btn-tutorial').textContent, 'Tutorial');

    assert.ok(document.getElementById('fatal-error').classList.contains('hidden'), 'no fatal error overlay');
    assert.deepEqual(errors, [], `no console errors: ${errors.join('\n')}`);
  } finally {
    console.error = origError;
    window.close();
  }
});
