/**
 * Visual-effects system. It consumes the gameplay events emitted by the
 * match (damage, casts, deaths...) and turns them into particles, rings,
 * slashes, floating numbers and screen shake. It never feeds back into the
 * simulation, so dropping effects on a slow device is always safe.
 */

import { TAU, createRng } from '../core/util.js';

const MAX_PARTICLES = 420;

export class FxSystem {
  constructor() {
    this.rng = createRng(7);
    this.particles = [];
    this.rings = [];
    this.slashes = [];
    this.floaters = [];
    this.bolts = [];
    this.shake = 0;
    this.lowQuality = false;
    this.shakeEnabled = true;
  }

  clear() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.slashes.length = 0;
    this.floaters.length = 0;
    this.bolts.length = 0;
    this.shake = 0;
  }

  addShake(v) { if (this.shakeEnabled === false) return; this.shake = Math.min(1, Math.max(this.shake, v)); }

  /** Lightning polyline (world points) that fades quickly. */
  addBolt(pts, color = '#ffffff', life = 0.22) {
    if (!pts || pts.length < 2) return;
    if (this.bolts.length > 16) this.bolts.shift();
    this.bolts.push({ pts: pts.map((p) => ({ x: p.x, y: p.y })), color, life, max: life });
  }

  spark(x, y, color, count = 6, speed = 160, life = 0.4, size = 3) {
    if (this.lowQuality) count = Math.ceil(count / 2);
    for (let i = 0; i < count && this.particles.length < MAX_PARTICLES; i++) {
      const a = this.rng.range(0, TAU);
      const s = speed * this.rng.range(0.3, 1);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life * this.rng.range(0.7, 1.2), size: size * this.rng.range(0.6, 1.3), color, drag: 3.2, shape: 'dot' });
    }
  }

  petal(x, y, color, life = 0.8) {
    if (this.particles.length >= MAX_PARTICLES) return;
    this.particles.push({ x, y, vx: this.rng.range(-20, 20), vy: this.rng.range(-30, -5), life, max: life, size: this.rng.range(2, 3.6), color, drag: 1.2, shape: 'dot' });
  }

  ring(x, y, r, color, { life = 0.45, width = 4, from = 0.2 } = {}) {
    this.rings.push({ x, y, r, color, life, max: life, width, from });
  }

  floater(x, y, text, color, size = 16, life = 0.9) {
    if (this.floaters.length > 40) this.floaters.shift();
    this.floaters.push({ x: x + this.rng.range(-10, 10), y, vy: -46, text: String(text), color, size, life, max: life });
  }

  /** Footstep trail for cosmetics (visual only). */
  trail(unit, color) {
    if (!unit.moving || !color || this.rng.next() > 0.45) return;
    if (this.particles.length >= MAX_PARTICLES) return;
    const a = unit.facing + Math.PI + this.rng.range(-0.5, 0.5);
    this.particles.push({
      x: unit.x + Math.cos(a) * unit.radius * 0.8, y: unit.y + Math.sin(a) * unit.radius * 0.8,
      vx: Math.cos(a) * 20, vy: Math.sin(a) * 20 - 10, life: 0.7, max: 0.7, size: this.rng.range(2, 4), color, drag: 2, shape: 'dot',
    });
  }

  /**
   * Converts match events into effects and returns them for audio/UI use
   * (the caller drains `match.events`).
   */
  consume(events, match) {
    const player = match.player;
    const involved = (e) => e && (e.isPlayer);
    for (const ev of events) {
      switch (ev.type) {
        case 'damage': {
          const t = ev.target;
          const mine = involved(ev.src) || involved(t);
          if (ev.amount >= 1 && (mine || ev.kind !== 'zone')) {
            let color = '#e8e8f0';
            let size = 12;
            if (involved(ev.src)) { color = '#ffe08a'; size = 17; }
            else if (involved(t)) { color = '#ff6b6b'; size = 17; }
            if (mine || this.floaters.length < 14) this.floater(t.x, t.y - t.radius - 18, Math.round(ev.amount), color, size);
          }
          this.spark(t.x, t.y, t.team === 0 ? '#9fe6ff' : '#ff8aa0', 4, 140, 0.35, 2.6);
          if (involved(t)) this.addShake(Math.min(0.5, 0.12 + ev.amount / 400));
          break;
        }
        case 'heal':
          if (involved(ev.target) || involved(ev.src)) this.floater(ev.target.x, ev.target.y - ev.target.radius - 18, `+${Math.round(ev.amount)}`, '#8cf2a0', 14);
          if (this.rng.next() < 0.3) this.petal(ev.target.x + this.rng.range(-12, 12), ev.target.y, '#9bffb0');
          break;
        case 'shield':
          this.ring(ev.target.x, ev.target.y, ev.target.radius + 14, '#bfe9ff', { life: 0.4, width: 3 });
          break;
        case 'hit':
          this.spark(ev.x, ev.y, ev.color || '#fff', ev.big ? 12 : 6, ev.big ? 240 : 170, 0.4, ev.big ? 3.6 : 2.6);
          break;
        case 'death': {
          const u = ev.unit;
          this.spark(u.x, u.y, u.champ.palette.glow, 28, 260, 0.8, 4);
          this.ring(u.x, u.y, 90, u.team === 0 ? '#9fe6ff' : '#ff6a86', { life: 0.6, width: 5 });
          if (u.isPlayer) this.addShake(0.7);
          else if (Math.hypot(u.x - player.x, u.y - player.y) < 500) this.addShake(0.2);
          break;
        }
        case 'respawn':
          this.ring(ev.unit.x, ev.unit.y, 70, '#ffffff', { life: 0.6, width: 4 });
          this.spark(ev.unit.x, ev.unit.y, '#fff3b0', 16, 180, 0.7, 3.5);
          break;
        case 'ring':
          this.ring(ev.x, ev.y, ev.r, ev.color, { life: ev.burst ? 0.55 : 0.5, width: ev.burst ? 7 : 4, from: ev.burst ? 0.15 : 0.5 });
          if (ev.burst) this.spark(ev.x, ev.y, ev.color, 18, 300, 0.6, 3.5);
          break;
        case 'blink': {
          const { from, to, color } = ev;
          const n = 14;
          for (let i = 0; i <= n; i++) {
            const t = i / n;
            this.spark(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, color, 1, 50, 0.45, 3);
          }
          this.ring(from.x, from.y, 50, color, { life: 0.4 });
          this.ring(to.x, to.y, 60, color, { life: 0.45, width: 5 });
          break;
        }
        case 'cast':
          if (ev.slot === 'ult') {
            this.ring(ev.unit.x, ev.unit.y, 160, ev.unit.champ.palette.glow, { life: 0.7, width: 8, from: 0.1 });
            if (ev.unit.isPlayer) this.addShake(0.45);
          }
          break;
        case 'basic': {
          const u = ev.unit;
          if (ev.melee) {
            this.slashes.push({ x: u.x, y: u.y, a: Math.atan2(ev.dy, ev.dx), r: u.champ.basic.range + 8, arc: u.champ.basic.arc, color: u.champ.palette.glow, life: 0.18, max: 0.18 });
          } else {
            this.spark(u.x + ev.dx * u.radius * 1.4, u.y + ev.dy * u.radius * 1.4, u.champ.palette.glow, 4, 90, 0.25, 2.5);
          }
          break;
        }
        case 'burst':
          this.ring(ev.zone.x, ev.zone.y, ev.zone.r, ev.zone.color, { life: 0.5, width: 7, from: 0.3 });
          this.spark(ev.zone.x, ev.zone.y, ev.zone.color, 22, 260, 0.6, 4);
          if (ev.zone.style === 'strike') {
            this.addBolt([{ x: ev.zone.x + 40, y: ev.zone.y - 420 }, { x: ev.zone.x, y: ev.zone.y }], '#e6f6ff');
            if (Math.hypot(ev.zone.x - player.x, ev.zone.y - player.y) < 600) this.addShake(0.35);
          } else if (ev.zone.style === 'vent' || ev.zone.style === 'sunburst') {
            if (Math.hypot(ev.zone.x - player.x, ev.zone.y - player.y) < 600) this.addShake(0.3);
          }
          break;
        case 'bolt':
          this.addBolt(ev.pts, ev.color);
          break;
        case 'quake':
          if (Math.hypot(ev.x - player.x, ev.y - player.y) < 700) this.addShake(ev.power || 0.4);
          break;
        case 'channelTick':
          this.ring(ev.unit.x, ev.unit.y, ev.radius, ev.color, { life: 0.25, width: 4, from: 0.3 });
          this.addShake(0.1);
          break;
        case 'projectileEnd':
          this.spark(ev.x, ev.y, ev.color, 4, 100, 0.3, 2.4);
          break;
        default:
          break;
      }
    }
  }

  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 2.2);
    for (const p of this.particles) {
      p.life -= dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const s of this.slashes) s.life -= dt;
    this.slashes = this.slashes.filter((s) => s.life > 0);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    for (const f of this.floaters) { f.life -= dt; f.y += f.vy * dt; f.vy *= 0.94; }
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }
}
