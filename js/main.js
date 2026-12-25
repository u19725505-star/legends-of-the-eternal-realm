/**
 * Entry point: wires the simulation, renderer, input, audio, progression and
 * UI together and runs the game loop. Everything lives inside the Game
 * class; the only global (in debug mode) is `window.__eternalRealm`.
 */

import { CHAMPIONS, PLAYABLE_IDS } from './data/champions.js';
import { DIFFICULTIES } from './data/progression-data.js';
import { REALM_IDS, getRealm } from './data/realms.js';
import { TUTORIAL_STEPS, TutorialTracker } from './data/tutorial.js';
import { ARENA, getArena } from './game/arena.js';
import { Match } from './game/match.js';
import { Progression } from './systems/progression.js';
import { AudioManager } from './core/audio.js';
import { InputManager } from './core/input.js';
import { FxSystem } from './render/fx.js';
import { Renderer } from './render/renderer.js';
import {
  Hud, ScreenManager, el, renderCodex, renderIntro, renderProfile, renderRealms, renderResults, renderSelect, renderSettings,
  renderSoundButtons, renderTitle, syncPressed,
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
      realm: REALM_IDS.includes(s.lastRealm) ? s.lastRealm : REALM_IDS[0],
    };
    this.tutorial = null; // TutorialTracker while the training match is running
    this.codexTab = 'story';

    this.audio = new AudioManager();
    this.audio.muted = !!s.muted;
    this.audio.volume = typeof s.volume === 'number' ? s.volume : 0.7;
    this.audio.sfxVolume = typeof s.sfxVolume === 'number' ? s.sfxVolume : 1;
    this.audio.ambientVolume = typeof s.ambientVolume === 'number' ? s.ambientVolume : 0.6;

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
    this.applyQualitySettings();
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

    this.refreshTitle();
    renderSoundButtons(this.audio.muted);
    this.screens.show('title');
    requestAnimationFrame((t) => this.frame(t));
  }

  /* ---------------- ui wiring ---------------- */

  bindUi() {
    const actions = {
      play: () => this.goRealms(),
      'back-title': () => this.goTitle(),
      codex: () => { renderCodex(this.prog, this.codexTab); this.screens.show('codex'); },
      'codex-tab': (t) => { this.codexTab = t.dataset.tab; renderCodex(this.prog, this.codexTab); },
      profile: () => { renderProfile(this.prog); this.screens.show('profile'); },
      howto: () => this.screens.show('howto'),
      settings: () => { renderSettings(this.prog); this.screens.show('settings'); },
      'toggle-sound': () => this.toggleSound(),
      'select-realm': (t) => { this.selection.realm = t.dataset.realm; renderRealms(this.prog, this.selection); },
      'to-realms': () => this.goRealms(),
      'select-champ': (t) => { this.selection.champ = t.dataset.champ; renderSelect(this.prog, this.selection); },
      'set-diff': (t) => { this.selection.difficulty = t.dataset.diff; renderSelect(this.prog, this.selection); },
      'to-intro': () => this.goIntro(false),
      tutorial: () => this.startTutorial(),
      'skip-tutorial': () => this.endTutorial(true),
      'to-select': () => this.goSelect(),
      'start-match': () => this.startMatch(),
      'play-again': () => this.startMatch(),
      pause: () => this.togglePause(),
      resume: () => this.togglePause(),
      restart: () => { this.hidePause(); this.startMatch(); },
      forfeit: () => this.forfeit(),
      equip: (t) => { if (this.prog.equip(t.dataset.cosmetic)) { renderProfile(this.prog); } },
      'save-name': () => { this.prog.setName(el('name-input').value); renderProfile(this.prog); this.refreshTitle(); },
      'set-quality': (t) => { this.prog.updateSettings({ quality: t.dataset.quality }); this.applyQualitySettings(); renderSettings(this.prog); },
      'set-shake': (t) => { this.prog.updateSettings({ screenShake: t.dataset.shake === 'on' }); this.applyQualitySettings(); renderSettings(this.prog); },
      'set-default-diff': (t) => { this.selection.difficulty = t.dataset.diff; this.prog.updateSettings({ difficulty: t.dataset.diff }); renderSettings(this.prog); },
      'export-save': () => { el('save-text').value = this.prog.store.exportText(); el('save-text').select(); renderSettings(this.prog, 'Save exported. Copy the text and keep it somewhere safe.'); },
      'import-save': () => {
        const r = this.prog.store.importText(el('save-text').value);
        if (r.ok) { this.prog.ensureChallenges(); this.reloadSettingsFromSave(); renderSettings(this.prog, 'Save imported successfully.'); this.refreshTitle(); }
        else renderSettings(this.prog, `Could not import: ${r.error}`);
      },
      'restore-backup': () => {
        const r = this.prog.store.restoreBackup();
        if (r.ok) { this.prog.ensureChallenges(); this.reloadSettingsFromSave(); renderSettings(this.prog, 'Backup restored.'); this.refreshTitle(); }
        else renderSettings(this.prog, `Could not restore: ${r.error}`);
      },
      'reset-progress': () => {
        if (window.confirm('Erase all progress on this device? This cannot be undone.')) {
          this.prog.resetAll();
          this.reloadSettingsFromSave();
          if (this.screens.current === 'settings') renderSettings(this.prog, 'All progress erased.');
          else renderProfile(this.prog);
          this.refreshTitle();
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
      syncPressed();
    });
    // Non-<button> controls with a data-action (the profile chip) must work from the keyboard too.
    document.addEventListener('keydown', (e) => {
      const t = e.target;
      if ((e.key === 'Enter' || e.key === ' ') && t && t.matches && t.matches('[role="button"][data-action]')) {
        e.preventDefault();
        t.click();
      }
    });
    const slider = (id, apply, key) => el(id).addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      apply(v);
      this.prog.updateSettings({ [key]: v });
      this.audio.unlock();
    });
    slider('set-volume', (v) => this.audio.setVolume(v), 'volume');
    slider('set-sfx', (v) => { this.audio.setSfxVolume(v); this.audio.play('hit'); }, 'sfxVolume');
    slider('set-ambient', (v) => this.audio.setAmbientVolume(v), 'ambientVolume');
    // Browsers require a gesture before audio can start (iOS Safari especially).
    const unlock = () => this.audio.unlock();
    // iOS Safari only counts some events (touchend / click) as activation, so listen for all of them.
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    window.addEventListener('click', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
  }

  bindGlobalGuards() {
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 200));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.autoPause();
      else if (this.audio.ctx) this.audio.unlock(); // iOS may leave the context suspended / interrupted while hidden
    });
    window.addEventListener('blur', () => this.autoPause());
    // Stop page zoom / scroll gestures only while a match is being played.
    document.addEventListener('gesturestart', (e) => { if (this.mode !== 'menu') e.preventDefault(); });
    document.addEventListener('touchmove', (e) => {
      if (document.body.classList.contains('playing') && !e.target.closest('#overlay-pause')) e.preventDefault();
    }, { passive: false });
    // Focus trap for the pause dialog (Esc / P to resume is handled by the input manager, see `resumeKeys`).
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'paused') return;
      if (e.key === 'Tab') {
        const items = [...el('overlay-pause').querySelectorAll('button:not(:disabled)')];
        if (!items.length) return;
        const i = items.indexOf(document.activeElement);
        const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === items.length - 1 ? 0 : i + 1);
        e.preventDefault();
        items[next].focus();
      }
    });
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
    this.refreshTitle();
    this.screens.show('title');
  }

  refreshTitle() {
    renderTitle(this.prog);
    el('btn-tutorial').textContent = this.prog.settings.tutorialDone ? 'Tutorial' : 'Tutorial ★ Start here';
  }

  goRealms() {
    this.endMatchView();
    renderRealms(this.prog, this.selection);
    this.screens.show('realms');
  }

  goSelect() {
    this.endMatchView();
    renderSelect(this.prog, this.selection);
    this.screens.show('select');
  }

  goIntro(tutorial) {
    this.pendingTutorial = tutorial;
    renderIntro(this.selection.realm, this.selection.champ, this.selection.difficulty, tutorial);
    el('btn-start-match').textContent = tutorial ? 'Begin Training' : 'Enter the Arena';
    this.screens.show('intro');
  }

  /** Guided first match: Dawnspire Reach, Auren, gentle opposition. */
  startTutorial() {
    this.selection.realm = 'dawnspire';
    this.selection.champ = 'auren';
    this.selection.difficulty = 'initiate';
    this.goIntro(true);
  }

  /** Re-applies audio, quality and screen-shake preferences from the save. */
  applyQualitySettings() {
    const s = this.prog.settings;
    const q = s.quality || 'auto';
    const weak = q === 'auto' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches && (navigator.hardwareConcurrency || 8) <= 4;
    this.renderer.lowQuality = q === 'low' || weak;
    this.fx.lowQuality = this.renderer.lowQuality;
    this.fx.shakeEnabled = s.screenShake !== false;
  }

  reloadSettingsFromSave() {
    const s = this.prog.settings;
    this.audio.setVolume(typeof s.volume === 'number' ? s.volume : 0.7);
    this.audio.setSfxVolume(typeof s.sfxVolume === 'number' ? s.sfxVolume : 1);
    this.audio.setAmbientVolume(typeof s.ambientVolume === 'number' ? s.ambientVolume : 0.6);
    this.audio.setMuted(!!s.muted);
    renderSoundButtons(this.audio.muted);
    if (PLAYABLE_IDS.includes(s.lastChampion)) this.selection.champ = s.lastChampion;
    if (DIFFICULTIES[s.difficulty]) this.selection.difficulty = s.difficulty;
    if (REALM_IDS.includes(s.lastRealm)) this.selection.realm = s.lastRealm;
    this.applyQualitySettings();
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
    el('tutorial-hint').classList.add('hidden');
    this.tutorial = null;
    document.body.classList.remove('playing');
    document.body.classList.add('menu-mode');
    this.audio.stopAmbient();
    this.hidePause();
    this.renderer.resize();
  }

  /* ---------------- match lifecycle ---------------- */

  startMatch() {
    const tutorial = !!this.pendingTutorial;
    this.pendingTutorial = false;
    // The tutorial always uses its own setup and must not overwrite the player's preferences.
    if (!tutorial) this.prog.updateSettings({ lastChampion: this.selection.champ, difficulty: this.selection.difficulty, lastRealm: this.selection.realm });
    const realm = getRealm(this.selection.realm);
    this.prog.discoverRealm(realm.id);
    this.renderer.setArena(getArena(realm.id));
    this.renderer.resize();
    this.match = new Match({
      playerChampId: this.selection.champ,
      realmId: realm.id,
      difficulty: this.selection.difficulty,
      cosmetics: this.prog.matchCosmetics(),
    });
    this.fx.clear();
    this.applyQualitySettings();
    this.renderer.updateCamera(this.match, 0, true);
    this.hud.setup(CHAMPIONS[this.selection.champ], realm);
    this.tutorial = tutorial ? new TutorialTracker(this.match) : null;
    this.showTutorialStep();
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
    this.audio.startAmbient(realm.id);
  }

  /* ---------------- tutorial ---------------- */

  showTutorialStep() {
    const box = el('tutorial-hint');
    const t = this.tutorial;
    if (!t || !t.step) { box.classList.add('hidden'); return; }
    const step = t.step;
    const touch = document.body.classList.contains('touch');
    box.classList.remove('hidden', 'done');
    el('tutorial-step').textContent = `Training · step ${t.index + 1} of ${TUTORIAL_STEPS.length}`;
    el('tutorial-title').textContent = step.title;
    el('tutorial-text').textContent = touch ? step.touch : step.keys;
    if (step.id === 'finish') box.classList.add('done');
  }

  /** Marks the tutorial as done (completed or skipped) and hides the hint. */
  endTutorial(skipped) {
    this.tutorial = null;
    el('tutorial-hint').classList.add('hidden');
    this.prog.updateSettings({ tutorialDone: true });
    if (skipped) this.hud.announce('Tutorial skipped — good luck!', 'good');
  }

  togglePause() {
    if (this.mode === 'playing' && this.match && this.match.state !== 'ended') {
      this.mode = 'paused';
      this.input.setEnabled(false);
      this.input.resumeKeys = true;
      el('overlay-pause').classList.remove('hidden');
      const resumeBtn = el('overlay-pause').querySelector('[data-action="resume"]');
      if (resumeBtn) resumeBtn.focus({ preventScroll: true });
    } else if (this.mode === 'paused') {
      this.hidePause();
      this.mode = 'playing';
      this.input.resumeKeys = false;
      this.input.setEnabled(true);
      this.last = performance.now();
    }
  }

  hidePause() {
    el('overlay-pause').classList.add('hidden');
    this.input.resumeKeys = false;
    // Release focus so Space / Enter during play never re-press a pause-menu button.
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  }

  autoPause() {
    if (this.mode === 'playing' && this.match && this.match.state === 'running') this.togglePause();
  }

  forfeit() {
    if (!this.match) return;
    this.hidePause();
    this.input.resumeKeys = false;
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
    if (this.tutorial && m.state === 'running') {
      if (this.tutorial.update(m, dt)) {
        if (this.tutorial.complete) this.endTutorial(false);
        else this.showTutorialStep();
      }
    }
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
