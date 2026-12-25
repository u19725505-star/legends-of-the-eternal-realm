/**
 * Input manager: keyboard + mouse on desktop, virtual joystick + ability
 * buttons on touch devices. It produces a single "intent" object per frame
 * that the match applies to the player champion.
 *
 * Desktop:  WASD / arrows move, mouse aims, LMB / Space = basic attack,
 *           Q / E / F (or 1 / 2 / 3) = abilities, R (or 4) = ultimate, Esc / P = pause.
 * Touch:    floating joystick on the left, big attack button + 3 abilities + ult
 *           on the right. Tap = auto-aim at the nearest enemy; drag a button to aim.
 */

import { aimAt, aimDir } from '../game/abilities.js';
import { isTargetable } from '../game/combat.js';

const KEY_ABILITIES = { KeyQ: 'a1', Digit1: 'a1', KeyE: 'a2', Digit2: 'a2', KeyF: 'a3', Digit3: 'a3', KeyR: 'ult', Digit4: 'ult' };
const AIM_DRAG_THRESHOLD = 22;

/** Pointer capture keeps drags working outside the element; it can throw for stale pointers, so never let it break input. */
function capture(el, pointerId) {
  try { el.setPointerCapture?.(pointerId); } catch { /* ignore */ }
}

export class InputManager {
  /**
   * @param {HTMLCanvasElement} canvas the game canvas (mouse aiming)
   * @param {HTMLElement} touchLayer element hosting the joystick (left half of screen)
   * @param {{ onPause: () => void }} handlers
   */
  constructor(canvas, touchLayer, handlers) {
    this.canvas = canvas;
    this.touchLayer = touchLayer;
    this.handlers = handlers;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, screenX: 0, screenY: 0, down: false, active: false };
    this.touchMode = false;
    this.enabled = false;
    this.queuedCasts = [];
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
    this.attackHeld = false;
    this.attackAim = null; // {dx,dy} from dragging the attack button
    this.buttonDrags = new Map(); // pointerId -> {slot, sx, sy, dx, dy, el}
    this.camera = null;
    this.bindKeyboard();
    this.bindMouse();
    this.bindTouchStick();
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) this.reset();
  }

  reset() {
    this.keys.clear();
    this.mouse.down = false;
    this.stick.active = false;
    this.stick.id = null;
    this.stick.x = this.stick.y = 0;
    this.attackHeld = false;
    this.attackAim = null;
    this.buttonDrags.clear();
    this.queuedCasts.length = 0;
    this.onStickChange?.(this.stick);
  }

  /* ---------------- keyboard / mouse ---------------- */

  bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      // Esc / P toggle pause. While the game is paused the input is disabled but these two keys must still
      // work (to resume), so this is the single place that handles them: one key press = one toggle.
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!this.enabled && !this.resumeKeys) return;
        e.preventDefault();
        if (!e.repeat) this.handlers.onPause();
        return;
      }
      if (!this.enabled) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      const slot = KEY_ABILITIES[e.code];
      if (slot) this.queuedCasts.push({ slot, aim: null });
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.reset());
  }

  bindMouse() {
    // Listen on the window (not the canvas): the invisible touch layer sits above the canvas
    // on the left of the screen and would otherwise swallow mouse input there.
    const ignore = (e) => e.pointerType === 'touch' || !this.enabled || (e.target.closest && e.target.closest('button, .overlay, .screen'));
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.mouse.screenX = e.clientX;
      this.mouse.screenY = e.clientY;
      if (this.enabled) this.mouse.active = true;
    });
    window.addEventListener('pointerdown', (e) => {
      if (ignore(e)) return;
      this.mouse.screenX = e.clientX;
      this.mouse.screenY = e.clientY;
      this.mouse.active = true;
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2) this.queuedCasts.push({ slot: 'a2', aim: null });
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch' && e.button === 0) this.mouse.down = false;
    });
    window.addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
  }

  /* ---------------- touch ---------------- */

  bindTouchStick() {
    const layer = this.touchLayer;
    layer.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || !this.enabled || this.stick.id !== null) return;
      this.touchMode = true;
      capture(layer, e.pointerId);
      this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, active: true };
      this.onStickChange?.(this.stick);
      e.preventDefault();
    });
    layer.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.stick.id) return;
      const max = 56;
      let dx = e.clientX - this.stick.ox;
      let dy = e.clientY - this.stick.oy;
      const l = Math.hypot(dx, dy);
      if (l > max) { dx = (dx / l) * max; dy = (dy / l) * max; }
      this.stick.x = dx / max;
      this.stick.y = dy / max;
      this.onStickChange?.(this.stick);
      e.preventDefault();
    });
    const end = (e) => {
      if (e.pointerId !== this.stick.id) return;
      this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false };
      this.onStickChange?.(this.stick);
    };
    layer.addEventListener('pointerup', end);
    layer.addEventListener('pointercancel', end);
  }

  /**
   * Wires a DOM button as an ability / attack control for touch + mouse clicks.
   * Dragging beyond a threshold aims; a quick tap auto-aims.
   */
  bindButton(el, slot) {
    const isAttack = slot === 'basic';
    el.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      if (e.pointerType === 'touch') this.touchMode = true;
      capture(el, e.pointerId);
      this.buttonDrags.set(e.pointerId, { slot, sx: e.clientX, sy: e.clientY, dx: 0, dy: 0, aimed: false, el });
      el.classList.add('pressed');
      if (isAttack) this.attackHeld = true;
      e.preventDefault();
      e.stopPropagation();
    });
    el.addEventListener('pointermove', (e) => {
      const d = this.buttonDrags.get(e.pointerId);
      if (!d) return;
      const dx = e.clientX - d.sx;
      const dy = e.clientY - d.sy;
      if (Math.hypot(dx, dy) > AIM_DRAG_THRESHOLD) {
        d.dx = dx; d.dy = dy; d.aimed = true;
        if (isAttack) this.attackAim = { dx, dy };
      }
      e.preventDefault();
    });
    const release = (e, cancelled) => {
      const d = this.buttonDrags.get(e.pointerId);
      if (!d) return;
      this.buttonDrags.delete(e.pointerId);
      el.classList.remove('pressed');
      if (isAttack) { this.attackHeld = false; this.attackAim = null; return; }
      if (!cancelled) this.queuedCasts.push({ slot, aim: d.aimed ? { dragX: d.dx, dragY: d.dy } : null });
    };
    el.addEventListener('pointerup', (e) => release(e, false));
    el.addEventListener('pointercancel', (e) => release(e, true));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ---------------- intent ---------------- */

  /** Converts a screen point to world coordinates using the active camera. */
  screenToWorld(sx, sy) {
    const cam = this.camera;
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (sx - rect.left - rect.width / 2) / cam.zoomCss + cam.x,
      y: (sy - rect.top - rect.height / 2) / cam.zoomCss + cam.y,
    };
  }

  /** Nearest targetable enemy within `range` (used for touch auto-aim). */
  nearestEnemy(match, u, range) {
    let best = null;
    let bd = range * range;
    for (const e of match.units) {
      if (!e.alive || e.team === u.team || !isTargetable(e)) continue;
      const d = (e.x - u.x) ** 2 + (e.y - u.y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /** Builds this frame's intent for the player's champion. */
  buildIntent(match) {
    const u = match.player;
    const intent = { mx: 0, my: 0, face: null, aim: null, basic: false, casts: [] };
    if (!this.enabled || !u.alive) { this.queuedCasts.length = 0; return intent; }

    /* movement */
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.stick.active) { mx += this.stick.x; my += this.stick.y; }
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    intent.mx = mx;
    intent.my = my;

    /* default aim: mouse pointer, else nearest enemy, else movement / facing direction */
    let defaultAim;
    if (!this.touchMode && this.mouse.active && this.camera) {
      const w = this.screenToWorld(this.mouse.screenX, this.mouse.screenY);
      defaultAim = aimAt(u, w.x, w.y);
    } else {
      const near = this.nearestEnemy(match, u, 520);
      if (near) defaultAim = aimAt(u, near.x, near.y);
      else if (ml > 0.1) defaultAim = aimDir(u, mx, my);
      else defaultAim = aimDir(u, Math.cos(u.facing), Math.sin(u.facing));
    }
    if (!this.touchMode) intent.face = { x: defaultAim.dx, y: defaultAim.dy };
    else if (this.nearestEnemy(match, u, 520)) intent.face = { x: defaultAim.dx, y: defaultAim.dy };

    /* basic attack */
    const attackKey = this.keys.has('Space') || this.mouse.down;
    if (attackKey || this.attackHeld) {
      intent.basic = true;
      intent.aim = this.attackAim ? aimDir(u, this.attackAim.dx, this.attackAim.dy) : defaultAim;
      if (this.attackAim) intent.face = { x: intent.aim.dx, y: intent.aim.dy };
    }

    /* queued ability casts */
    for (const c of this.queuedCasts) {
      let aim = defaultAim;
      if (c.aim && c.aim.dragX !== undefined) aim = aimDir(u, c.aim.dragX, c.aim.dragY, 360);
      intent.casts.push({ slot: c.slot, aim });
    }
    this.queuedCasts.length = 0;
    return intent;
  }
}
