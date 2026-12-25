/**
 * Entry point: wires the simulation, renderer, input, audio, progression and
 * UI together and runs the game loop. Everything lives inside the Game
 * class; the only global (in debug mode) is `window.__eternalRealm`.
 */

import { CHAMPIONS, PLAYABLE_IDS } from './data/champions.js';
import { DIFFICULTIES } from './data/progression-data.js';
import { ARENA } from './game/arena.js';
import { Match } from './game/match.js';
import { Progression } from './systems/progression.js';
import { AudioManager } from './core/audio.js';
import { InputManager } from './core/input.js';
import { FxSystem } from './render/fx.js';
import { Renderer } from './render/renderer.js';
import {
  Hud, ScreenManager, el, renderCodex, renderIntro, renderProfile, renderResults, renderSelect, renderSoundButtons, renderTitle,
} from './ui/ui.js';

const STEP = 1 / 60;
const END_DELAY = 1.8; // seconds of verdict banner before the results screen

class Game {
  constructor() {
    this.prog = new Progression();
    const s = this.prog.settings;
    this.selection = {
      champ: PLAYABLE_IDS.includes(s.lastChampion) ? s.lastChampion : PLAYABLE_IDS[0],
      difficulty: DIFFICULTIES[s.difficulty] ? s.difficulty : 'warrior',
    };

    this.audio = new AudioManager();
    this.audio.muted = !!s.muted;
    this.audio.volume = typeof s.volume === 'number' ? s.volume : 0.7;

    this.canvas = el('game-canvas');
    this.renderer = new Renderer(this.canvas, ARENA);
    this.fx = new FxSystem();
    this.screens = new ScreenManager();
    this.hud = new Hud();
    this.minimap = el('minimap');

    this.input = new InputManager(this.canvas, el('touch-layer'), { onPause: () => this.togglePause() });
    this.input.camera = this.renderer.camera;
    this.input.onStickChange = (st) => this.drawJoystick(st);
    document.querySelectorAll('#abilities .ab').forEach((b) => this.input.bindButton(b, b.dataset.slot));

    this.mode = 'menu'; // menu | playing | paused
    this.match = null;
    this.acc = 0;
    this.last = performance.now();
    this.endTimer = 0;
    this.recorded = false;
    this.lastCount = 99;
    this.errorCount = 0;

    this.bindUi();
    this.bindGlobalGuards();
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

    renderTitle(this.prog);
    renderSoundButtons(this.audio.muted);
    this.screens.show('title');
    requestAnimationFrame((t) => this.frame(t));
  }

  /* ---------------- ui wiring ---------------- */

  bindUi() {
    const actions = {
      play: () => this.goSelect(),
      'back-title': () => this.goTitle(),
      codex: () => { renderCodex(); this.screens.show('codex'); },
      profile: () => { renderProfile(this.prog); this.screens.show('profile'); },
      howto: () => this.screens.show('howto'),
      'toggle-sound': () => this.toggleSound(),
      'select-champ': (t) => { this.selection.champ = t.dataset.champ; renderSelect(this.prog, this.selection); },
      'set-diff': (t) => { this.selection.difficulty = t.dataset.diff; renderSelect(this.prog, this.selection); },
      'to-intro': () => { renderIntro(this.selection.champ, this.selection.difficulty); this.screens.show('intro'); },
      'to-select': () => this.goSelect(),
      'start-match': () => this.startMatch(),
      'play-again': () => this.startMatch(),
      pause: () => this.togglePause(),
      resume: () => this.togglePause(),
      restart: () => { this.hidePause(); this.startMatch(); },
      forfeit: () => this.forfeit(),
      equip: (t) => { if (this.prog.equip(t.dataset.cosmetic)) { renderProfile(this.prog); } },
      'save-name': () => { this.prog.setName(el('name-input').value); renderProfile(this.prog); renderTitle(this.prog); },
      'reset-progress': () => {
        if (window.confirm('Erase all progress on this device? This cannot be undone.')) {
          this.prog.resetAll();
          renderProfile(this.prog);
          renderTitle(this.prog);
        }
      },
    };
    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-action]');
      if (!t || t.disabled) return;
      this.audio.unlock();
      this.audio.play('ui');
      const fn = actions[t.dataset.action];
      if (fn) fn(t);
    });
    // Browsers require a gesture before audio can start (iOS Safari especially).
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
  }

  bindGlobalGuards() {
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.autoPause(); });
    window.addEventListener('blur', () => this.autoPause());
    // Stop page zoom / scroll gestures only while a match is being played.
    document.addEventListener('gesturestart', (e) => { if (this.mode !== 'menu') e.preventDefault(); });
    document.addEventListener('touchmove', (e) => {
      if (document.body.classList.contains('playing') && !e.target.closest('#overlay-pause')) e.preventDefault();
    }, { passive: false });
    window.addEventListener('error', (e) => this.fatal(e.error || e.message));
    window.addEventListener('unhandledrejection', (e) => this.fatal(e.reason));
  }

  onResize() {
    this.renderer.resize();
    if (this.match && this.mode !== 'menu') this.renderer.updateCamera(this.match, 0, true);
  }

  drawJoystick(st) {
    const j = el('joystick');
    j.classList.toggle('active', st.active);
    if (st.active) {
      j.style.left = `${st.ox}px`;
      j.style.top = `${st.oy}px`;
      el('joystick-knob').style.transform = `translate(${st.x * 56}px, ${st.y * 56}px)`;
    }
  }

  fatal(err) {
    const box = document.getElementById('fatal-error');
    if (!box) return;
    this.errorCount += 1;
    if (this.errorCount < 3) { console.error(err); return; } // tolerate isolated glitches
    box.classList.remove('hidden');
    box.innerHTML = `<h2>Something went wrong</h2><p>The game hit an unexpected error. Your saved progress is safe. Please reload the page.</p><pre style="white-space:pre-wrap">${String(err && err.stack ? err.stack : err).replace(/</g, '&lt;')}</pre>`;
  }

  /* ---------------- navigation ---------------- */

  goTitle() {
    this.endMatchView();
    renderTitle(this.prog);
    this.screens.show('title');
  }

  goSelect() {
    this.endMatchView();
    renderSelect(this.prog, this.selection);
    this.screens.show('select');
  }

  toggleSound() {
    this.audio.setMuted(!this.audio.muted);
    this.prog.updateSettings({ muted: this.audio.muted });
    renderSoundButtons(this.audio.muted);
  }

  /** Leaves the in-match presentation (HUD, input lock, ambience). */
  endMatchView() {
    this.mode = 'menu';
    this.match = null;
    this.input.setEnabled(false);
    el('hud').classList.add('hidden');
    el('verdict').classList.add('hidden');
    el('joystick').classList.remove('active');
    document.body.classList.remove('playing');
    document.body.classList.add('menu-mode');
    this.audio.stopAmbient();
    this.hidePause();
    this.renderer.resize();
  }

  /* ---------------- match lifecycle ---------------- */

  startMatch() {
    this.prog.updateSettings({ lastChampion: this.selection.champ, difficulty: this.selection.difficulty });
    this.renderer.resize();
    this.match = new Match({
      playerChampId: this.selection.champ,
      difficulty: this.selection.difficulty,
      cosmetics: this.prog.matchCosmetics(),
    });
    this.fx.clear();
    this.fx.lowQuality = this.renderer.lowQuality;
    this.renderer.updateCamera(this.match, 0, true);
    this.hud.setup(CHAMPIONS[this.selection.champ]);
    this.screens.show(null);
    el('hud').classList.remove('hidden');
    el('verdict').classList.add('hidden');
    el('respawn-overlay').classList.add('hidden');
    this.hidePause();
    document.body.classList.add('playing');
    document.body.classList.remove('menu-mode');
    this.input.setEnabled(true);
    this.mode = 'playing';
    this.acc = 0;
    this.endTimer = 0;
    this.recorded = false;
    this.lastCount = 99;
    this.last = performance.now();
    this.audio.unlock();
    this.audio.startAmbient();
  }

  togglePause() {
    if (this.mode === 'playing' && this.match && this.match.state !== 'ended') {
      this.mode = 'paused';
      this.input.setEnabled(false);
      el('overlay-pause').classList.remove('hidden');
    } else if (this.mode === 'paused') {
      this.hidePause();
      this.mode = 'playing';
      this.input.setEnabled(true);
      this.last = performance.now();
    }
  }

  hidePause() { el('overlay-pause').classList.add('hidden'); }

  autoPause() {
    if (this.mode === 'playing' && this.match && this.match.state === 'running') this.togglePause();
  }

  forfeit() {
    if (!this.match) return;
    this.hidePause();
    this.mode = 'playing';
    this.endTimer = 0;
    this.match.forfeit();
    this.handleEvents(); // processes the 'end' event
    this.finishMatch();
  }

  finishMatch() {
    if (this.recorded || !this.match || !this.match.result) return;
    this.recorded = true;
    const result = this.match.result;
    const summary = this.prog.recordMatch(result);
    renderResults(result, summary, this.prog);
    this.input.setEnabled(false);
    el('hud').classList.add('hidden');
    el('verdict').classList.add('hidden');
    el('joystick').classList.remove('active');
    document.body.classList.remove('playing');
    document.body.classList.add('menu-mode');
    this.audio.stopAmbient();
    this.mode = 'menu';
    this.renderer.resize();
    this.screens.show('results');
  }

  /* ---------------- events -> audio / hud ---------------- */

  handleEvents() {
    const m = this.match;
    if (!m) return;
    const events = m.events;
    m.events = [];
    if (!events.length) return;
    this.fx.consume(events, m);
    const p = m.player;
    const near = (x, y) => Math.hypot(x - p.x, y - p.y) < 650;
    for (const ev of events) {
      switch (ev.type) {
        case 'basic': if (near(ev.unit.x, ev.unit.y)) this.audio.play(ev.melee ? 'swing' : 'shoot'); break;
        case 'hit': if (near(ev.x, ev.y)) this.audio.play('hit'); break;
        case 'cast': if (near(ev.unit.x, ev.unit.y)) this.audio.play(ev.slot === 'ult' ? 'ult' : 'cast'); break;
        case 'heal': if (ev.target.isPlayer && Math.random() < 0.2) this.audio.play('heal'); break;
        case 'shield': if (near(ev.target.x, ev.target.y)) this.audio.play('shield'); break;
        case 'blink': this.audio.play('blink'); break;
        case 'death': this.audio.play(ev.unit.isPlayer || ev.killer === p ? 'death' : 'hit'); this.killFeed(ev); break;
        case 'respawn': if (ev.unit.isPlayer) this.audio.play('respawn'); break;
        case 'announce':
          this.hud.announce(ev.text, ev.tone);
          this.audio.play(ev.tone === 'bad' ? 'alert' : 'relic');
          break;
        case 'end':
          this.onMatchEnd(ev);
          break;
        default: break;
      }
    }
  }

  killFeed(ev) {
    const u = ev.unit;
    if (u.isPlayer) this.hud.announce(`You were defeated${ev.killer ? ` by ${ev.killer.name}` : ''}`, 'bad');
    else if (ev.killer && ev.killer.isPlayer) this.hud.announce(`You defeated ${u.name}!`, 'good');
  }

  onMatchEnd(ev) {
    if (ev.reason === 'forfeit') return;
    const v = el('verdict');
    v.textContent = ev.winner === 0 ? 'Victory' : 'Defeat';
    v.className = ev.winner === 0 ? 'win' : 'lose';
    this.audio.play(ev.winner === 0 ? 'victory' : 'defeat');
    this.input.setEnabled(false);
    this.endTimer = END_DELAY;
  }

  /* ---------------- loop ---------------- */

  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    try {
      if (this.mode === 'playing' && this.match) this.tickPlaying(dt);
      else if (this.mode === 'paused' && this.match) this.renderer.render(this.match, this.fx, 0);
      else this.renderer.renderBackdrop(dt);
      this.errorCount = Math.max(0, this.errorCount - 0.01);
    } catch (err) {
      this.fatal(err);
    }
  }

  tickPlaying(dt) {
    const m = this.match;
    if (this.input.touchMode && !document.body.classList.contains('touch')) document.body.classList.add('touch');

    this.acc += dt;
    let steps = 0;
    const intent = this.input.buildIntent(m);
    const noCasts = { ...intent, casts: [] };
    this.input.camera = this.renderer.camera;
    while (this.acc >= STEP && steps < 5) {
      m.update(STEP, m.state === 'ended' ? null : steps === 0 ? intent : noCasts);
      this.acc -= STEP;
      steps += 1;
      this.handleEvents();
    }
    if (steps === 5) this.acc = 0;

    // countdown beeps
    if (m.state === 'countdown') {
      const n = Math.ceil(m.countdown - 0.5);
      if (n !== this.lastCount) { this.lastCount = n; if (n > 0) this.audio.play('countdown'); else this.audio.play('go'); }
    }

    const cos = m.player.cosmetics;
    if (m.player.alive && cos && cos.trailColor) this.fx.trail(m.player, cos.trailColor);
    this.fx.update(dt);
    this.renderer.render(m, this.fx, dt);
    this.hud.update(m, dt);
    this.renderer.drawMinimap(this.minimap, m);

    if (m.state === 'ended' && !this.recorded) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) this.finishMatch();
    }
  }
}

function boot() {
  try {
    const game = new Game();
    if (new URLSearchParams(location.search).has('debug')) window.__eternalRealm = game;
  } catch (err) {
    console.error(err);
    const box = document.getElementById('fatal-error');
    if (box) {
      box.classList.remove('hidden');
      box.innerHTML = `<h2>Could not start the game</h2><p>Your browser may be too old (ES modules and Canvas 2D are required).</p><pre style="white-space:pre-wrap">${String(err && err.stack ? err.stack : err).replace(/</g, '&lt;')}</pre>`;
    }
  }
}

boot();
