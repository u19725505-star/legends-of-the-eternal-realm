/**
 * Canvas 2D renderer. Draws the arena (pre-rendered once into an offscreen
 * canvas), the Astral Relic, zones, projectiles, champions and effects.
 * The camera always shows ~720 world units vertically so combat looks the
 * same on phones, tablets and desktops.
 */

import { TAU, clamp, createRng, hexToRgba, lerp } from '../core/util.js';
import { drawUnit, drawUnitHud, TEAM_COLORS } from './champion-art.js';

const CACHE_SCALE = 1.25;
const CACHE_MARGIN = 260;
const VIEW_HEIGHT = 720;

export class Renderer {
  constructor(canvas, arena) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.arena = arena;
    this.dpr = 1;
    this.cssW = 0;
    this.cssH = 0;
    this.camera = { x: 0, y: 0, zoomCss: 1 };
    this.time = 0;
    this.cache = null;
    this.vignette = null;
    this.lowQuality = false;
    this.buildArenaCache();
    this.resize();
  }

  /* ---------------- sizing ---------------- */

  resize() {
    const c = this.canvas;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssW = Math.max(1, c.clientWidth);
    this.cssH = Math.max(1, c.clientHeight);
    c.width = Math.round(this.cssW * this.dpr);
    c.height = Math.round(this.cssH * this.dpr);
    this.camera.zoomCss = clamp(Math.min(this.cssH / VIEW_HEIGHT, this.cssW / 760), 0.4, 1.6);
    this.vignette = null;
  }

  /* ---------------- static arena art ---------------- */

  buildArenaCache() {
    const a = this.arena;
    const W = (a.halfW + CACHE_MARGIN) * 2;
    const H = (a.halfH + CACHE_MARGIN) * 2;
    const cv = document.createElement('canvas');
    cv.width = Math.round(W * CACHE_SCALE);
    cv.height = Math.round(H * CACHE_SCALE);
    const g = cv.getContext('2d');
    g.scale(CACHE_SCALE, CACHE_SCALE);
    g.translate(W / 2, H / 2);
    const rng = createRng(2024);

    // --- the void ---
    const bg = g.createRadialGradient(0, 0, 100, 0, 0, Math.max(W, H) * 0.6);
    bg.addColorStop(0, '#1b1440'); bg.addColorStop(0.6, '#0d0a24'); bg.addColorStop(1, '#05040f');
    g.fillStyle = bg;
    g.fillRect(-W / 2, -H / 2, W, H);
    for (let i = 0; i < 4; i++) { // nebula clouds
      const x = rng.range(-W / 2, W / 2); const y = rng.range(-H / 2, H / 2);
      const n = g.createRadialGradient(x, y, 10, x, y, rng.range(200, 380));
      const hue = rng.pick(['120,80,220', '60,120,220', '220,120,80']);
      n.addColorStop(0, `rgba(${hue},0.16)`); n.addColorStop(1, `rgba(${hue},0)`);
      g.fillStyle = n; g.fillRect(-W / 2, -H / 2, W, H);
    }
    for (let i = 0; i < 380; i++) {
      g.fillStyle = `rgba(255,255,${rng.int(200, 255)},${rng.range(0.15, 0.9)})`;
      const s = rng.range(0.5, 1.8);
      g.fillRect(rng.range(-W / 2, W / 2), rng.range(-H / 2, H / 2), s, s);
    }

    // --- platform shape: chamfered rectangle ---
    const ch = 110;
    const platform = () => {
      g.beginPath();
      g.moveTo(-a.halfW + ch, -a.halfH); g.lineTo(a.halfW - ch, -a.halfH); g.lineTo(a.halfW, -a.halfH + ch);
      g.lineTo(a.halfW, a.halfH - ch); g.lineTo(a.halfW - ch, a.halfH); g.lineTo(-a.halfW + ch, a.halfH);
      g.lineTo(-a.halfW, a.halfH - ch); g.lineTo(-a.halfW, -a.halfH + ch); g.closePath();
    };
    // underside / depth
    g.save(); g.translate(0, 26); platform(); g.fillStyle = '#0a0818'; g.fill(); g.restore();
    g.save(); platform(); g.shadowColor = 'rgba(255,200,110,0.45)'; g.shadowBlur = 46; g.fillStyle = '#241d3e'; g.fill(); g.restore();

    g.save();
    platform(); g.clip();
    const floor = g.createLinearGradient(-a.halfW, -a.halfH, a.halfW, a.halfH);
    floor.addColorStop(0, '#2d2748'); floor.addColorStop(0.5, '#38305a'); floor.addColorStop(1, '#2a2444');
    g.fillStyle = floor; g.fillRect(-a.halfW, -a.halfH, a.halfW * 2, a.halfH * 2);
    // flagstones
    g.strokeStyle = 'rgba(10,6,30,0.45)'; g.lineWidth = 2;
    for (let x = -a.halfW; x <= a.halfW; x += 110) { g.beginPath(); g.moveTo(x, -a.halfH); g.lineTo(x, a.halfH); g.stroke(); }
    for (let y = -a.halfH; y <= a.halfH; y += 110) { g.beginPath(); g.moveTo(-a.halfW, y); g.lineTo(a.halfW, y); g.stroke(); }
    for (let i = 0; i < 900; i++) { // weathering
      g.fillStyle = `rgba(${rng.pick(['255,255,255', '0,0,0'])},${rng.range(0.02, 0.07)})`;
      g.fillRect(rng.range(-a.halfW, a.halfW), rng.range(-a.halfH, a.halfH), rng.range(2, 14), rng.range(2, 8));
    }
    // central glow
    const glow = g.createRadialGradient(0, 0, 40, 0, 0, 520);
    glow.addColorStop(0, 'rgba(255,214,120,0.28)'); glow.addColorStop(1, 'rgba(255,214,120,0)');
    g.fillStyle = glow; g.fillRect(-a.halfW, -a.halfH, a.halfW * 2, a.halfH * 2);

    // base wards
    for (const w of a.wards) {
      const col = w.team === 0 ? '89,216,255' : '255,90,118';
      const wg = g.createRadialGradient(w.x, w.y, 10, w.x, w.y, w.radius + 80);
      wg.addColorStop(0, `rgba(${col},0.32)`); wg.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = wg; g.fillRect(w.x - 300, w.y - 300, 600, 600);
      g.strokeStyle = `rgba(${col},0.5)`; g.lineWidth = 3;
      g.beginPath(); g.arc(w.x, w.y, w.radius, 0, TAU); g.stroke();
      g.beginPath(); g.arc(w.x, w.y, w.radius * 0.62, 0, TAU); g.stroke();
      for (let i = 0; i < 12; i++) {
        const an = (i / 12) * TAU;
        g.beginPath(); g.moveTo(w.x + Math.cos(an) * w.radius * 0.68, w.y + Math.sin(an) * w.radius * 0.68);
        g.lineTo(w.x + Math.cos(an) * w.radius * 0.94, w.y + Math.sin(an) * w.radius * 0.94); g.stroke();
      }
    }

    // orrery rings engraved around the Relic
    g.strokeStyle = 'rgba(255,214,140,0.34)';
    for (const [r, lw] of [[a.relic.zoneRadius + 70, 2], [a.relic.zoneRadius + 150, 1.5], [a.relic.zoneRadius + 270, 1]]) {
      g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
    }
    g.lineWidth = 2;
    for (let i = 0; i < 48; i++) {
      const an = (i / 48) * TAU;
      const r1 = a.relic.zoneRadius + 70;
      const r2 = r1 + (i % 4 === 0 ? 26 : 12);
      g.beginPath(); g.moveTo(Math.cos(an) * r1, Math.sin(an) * r1); g.lineTo(Math.cos(an) * r2, Math.sin(an) * r2); g.stroke();
    }
    // orbiting planets (frozen in place: the orrery stopped at the Fracture)
    for (const [r, an, pr, col] of [[a.relic.zoneRadius + 150, 0.6, 9, '#f2c14e'], [a.relic.zoneRadius + 150, 3.4, 7, '#9b7dff'], [a.relic.zoneRadius + 270, 1.9, 11, '#5fcf7a'], [a.relic.zoneRadius + 270, 5.0, 8, '#59c8ff']]) {
      g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 14;
      g.beginPath(); g.arc(Math.cos(an) * r, Math.sin(an) * r, pr, 0, TAU); g.fill();
    }
    g.shadowBlur = 0;

    // First Fracture: glowing fault lines
    const fr = createRng(77);
    for (let k = 0; k < 7; k++) {
      let ang = (k / 7) * TAU + fr.range(-0.2, 0.2);
      let x = Math.cos(ang) * 200; let y = Math.sin(ang) * 200;
      const pts = [[x, y]];
      for (let s = 0; s < 14; s++) {
        ang += fr.range(-0.45, 0.45);
        x += Math.cos(ang) * fr.range(50, 90); y += Math.sin(ang) * fr.range(50, 90);
        pts.push([x, y]);
      }
      for (const [w, col, blur] of [[7, 'rgba(255,190,80,0.16)', 18], [2.2, 'rgba(255,236,170,0.65)', 0]]) {
        g.strokeStyle = col; g.lineWidth = w; g.shadowColor = '#ffc860'; g.shadowBlur = blur;
        g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
      }
    }
    g.shadowBlur = 0;
    g.restore();

    // --- rim ---
    platform(); g.lineWidth = 10; g.strokeStyle = '#6d5a3c'; g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#e8c984'; g.stroke();
    // broken columns hugging the edges (environmental storytelling)
    for (let i = 0; i < 18; i++) {
      const side = i % 4;
      const t = rng.range(-0.85, 0.85);
      let x; let y;
      if (side === 0) { x = t * a.halfW; y = -a.halfH - 34; } else if (side === 1) { x = t * a.halfW; y = a.halfH + 34; } else if (side === 2) { x = -a.halfW - 34; y = t * a.halfH; } else { x = a.halfW + 34; y = t * a.halfH; }
      const r = rng.range(14, 24);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(x + 6, y + 8, r, r * 0.8, 0, 0, TAU); g.fill();
      g.fillStyle = '#4a4068'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.fillStyle = '#6a5d8c'; g.beginPath(); g.arc(x - 2, y - 2, r * 0.7, 0, TAU); g.fill();
    }
    // tattered Dawn Vigil banners along the north/south rim
    for (let i = -4; i <= 4; i++) {
      for (const sy of [-1, 1]) {
        const x = i * 220; const y = sy * (a.halfH - 8);
        g.fillStyle = i % 2 ? 'rgba(242,193,78,0.75)' : 'rgba(120,200,255,0.55)';
        g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x + 14, y); g.lineTo(x + 12, y - sy * 36); g.lineTo(x, y - sy * 28); g.lineTo(x - 12, y - sy * 38); g.closePath(); g.fill();
      }
    }
    this.cache = cv;
  }

  /* ---------------- camera ---------------- */

  updateCamera(match, dt, snap = false) {
    const a = this.arena;
    const cam = this.camera;
    const target = match.player;
    const viewW = this.cssW / cam.zoomCss;
    const viewH = this.cssH / cam.zoomCss;
    const marginX = 140;
    const marginY = 140;
    const limX = Math.max(0, a.halfW + marginX - viewW / 2);
    const limY = Math.max(0, a.halfH + marginY - viewH / 2);
    const tx = clamp(target.x, -limX, limX);
    const ty = clamp(target.y, -limY, limY);
    const k = snap ? 1 : 1 - Math.pow(0.0008, dt);
    cam.x = lerp(cam.x, tx, k);
    cam.y = lerp(cam.y, ty, k);
  }

  /* ---------------- frame ---------------- */

  beginWorld(fx, shakeScale = 1) {
    const { ctx, dpr, camera: cam } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = cam.zoomCss * dpr;
    let sx = 0;
    let sy = 0;
    if (fx && fx.shake > 0) {
      const m = fx.shake * fx.shake * 14 * shakeScale;
      sx = (Math.random() - 0.5) * m; sy = (Math.random() - 0.5) * m;
    }
    ctx.setTransform(s, 0, 0, s, (this.cssW / 2) * dpr - cam.x * s + sx * dpr, (this.cssH / 2) * dpr - cam.y * s + sy * dpr);
  }

  drawCache() {
    const a = this.arena;
    const W = (a.halfW + CACHE_MARGIN) * 2;
    const H = (a.halfH + CACHE_MARGIN) * 2;
    this.ctx.drawImage(this.cache, -W / 2, -H / 2, W, H);
  }

  render(match, fx, dt) {
    this.time += dt;
    const ctx = this.ctx;
    this.updateCamera(match, dt);
    this.beginWorld(fx);
    this.drawCache();
    this.drawZones(match);
    this.drawRelicZone(match);
    this.drawObstacles();
    this.drawRelicCrystal(match);
    this.drawProjectiles(match);

    const viewer = match.player.team;
    const sorted = match.units.filter((u) => u.alive).sort((a, b) => a.y - b.y);
    for (const u of sorted) drawUnit(ctx, u, this.time, viewer);
    this.drawFx(fx);
    for (const u of sorted) drawUnitHud(ctx, u, this.camera.zoomCss, viewer);
    this.drawFloaters(fx);
    this.drawScreenOverlays(match);
  }

  /* ---------------- world layers ---------------- */

  drawObstacles() {
    const ctx = this.ctx;
    for (const o of this.arena.obstacles) {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath(); ctx.ellipse(o.x + 8, o.y + 12, o.r * 1.05, o.r * 0.85, 0, 0, TAU); ctx.fill();
      const g = ctx.createRadialGradient(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.1, o.x, o.y, o.r);
      g.addColorStop(0, '#8a7fb4'); g.addColorStop(0.6, '#5c5283'); g.addColorStop(1, '#3a3256');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#d9bd7e'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,225,150,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.62, 0, TAU); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const an = (i / 6) * TAU + o.x;
        ctx.beginPath(); ctx.moveTo(o.x + Math.cos(an) * o.r * 0.62, o.y + Math.sin(an) * o.r * 0.62); ctx.lineTo(o.x + Math.cos(an) * o.r * 0.85, o.y + Math.sin(an) * o.r * 0.85); ctx.stroke();
      }
    }
  }

  drawRelicZone(match) {
    const ctx = this.ctx;
    const r = match.relic;
    const t = this.time;
    const status = r.status;
    let base = '255,214,120';
    if (status === 'attuning-player') base = '89,216,255';
    else if (status === 'attuning-enemy') base = '255,90,118';
    else if (status === 'contested') base = '255,170,70';

    const g = ctx.createRadialGradient(r.x, r.y, 10, r.x, r.y, r.radius);
    g.addColorStop(0, `rgba(${base},0.05)`);
    g.addColorStop(0.85, `rgba(${base},${0.14 + 0.05 * Math.sin(t * 3)})`);
    g.addColorStop(1, `rgba(${base},0.32)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.radius, 0, TAU); ctx.fill();

    // rotating rune ring
    ctx.save();
    ctx.translate(r.x, r.y); ctx.rotate(t * 0.25);
    ctx.strokeStyle = `rgba(${base},0.7)`; ctx.lineWidth = 3;
    ctx.setLineDash([22, 14]);
    ctx.beginPath(); ctx.arc(0, 0, r.radius, 0, TAU); ctx.stroke();
    ctx.restore();

    // attunement tracks: outer = your team, inner = Hollow Court
    const tracks = [[r.radius - 12, r.progress[0], '#59d8ff'], [r.radius - 26, r.progress[1], '#ff5a76']];
    for (const [rad, val, col] of tracks) {
      ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(10,8,30,0.55)';
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
      if (val > 0.2) {
        ctx.strokeStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(r.x, r.y, rad, -Math.PI / 2, -Math.PI / 2 + (val / 100) * TAU); ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }
    ctx.lineCap = 'butt';
  }

  drawRelicCrystal(match) {
    const ctx = this.ctx;
    const r = match.relic;
    const t = this.time;
    const lead = r.progress[0] - r.progress[1];
    const col = Math.abs(lead) < 3 ? '#ffe9a8' : lead > 0 ? '#9ff0ff' : '#ff9aae';
    const bob = Math.sin(t * 1.6) * 6;
    // glow
    const gl = ctx.createRadialGradient(r.x, r.y + bob, 4, r.x, r.y + bob, 110);
    gl.addColorStop(0, hexToRgba('#ffffff', 0.55)); gl.addColorStop(0.3, hexToRgba(col, 0.3)); gl.addColorStop(1, hexToRgba(col, 0));
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(r.x, r.y + bob, 110, 0, TAU); ctx.fill();
    // ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(r.x, r.y + 40, 26 - bob * 0.4, 10, 0, 0, TAU); ctx.fill();
    // orbiting shards
    for (let i = 0; i < 5; i++) {
      const an = t * 0.9 + (i / 5) * TAU;
      const sx = r.x + Math.cos(an) * 48;
      const sy = r.y + bob + Math.sin(an) * 18 - 6;
      ctx.fillStyle = col; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx + 3.5, sy); ctx.lineTo(sx, sy + 6); ctx.lineTo(sx - 3.5, sy); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // crystal body (rotating diamond via x-scale)
    ctx.save();
    ctx.translate(r.x, r.y + bob - 4);
    ctx.scale(Math.max(0.25, Math.abs(Math.cos(t * 0.8))), 1);
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(22, -4); ctx.lineTo(0, 38); ctx.lineTo(-22, -4); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(10, -6); ctx.lineTo(0, 6); ctx.lineTo(-10, -6); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawZones(match) {
    const ctx = this.ctx;
    const t = this.time;
    for (const z of match.zones) {
      const c = z.color || '#ffffff';
      if (z.style === 'ward') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 2 + z.x);
        ctx.strokeStyle = hexToRgba(c, 0.25 + 0.2 * pulse); ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (0.96 + 0.03 * pulse), 0, TAU); ctx.stroke();
        continue;
      }
      if (z.delay > 0) { // telegraph
        const p = 1 - z.delay / z.maxDelay;
        ctx.fillStyle = hexToRgba(c, 0.12 + 0.18 * p);
        ctx.strokeStyle = hexToRgba(c, 0.9); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = hexToRgba(c, 0.3);
        ctx.beginPath(); ctx.arc(z.x, z.y, z.r * p, 0, TAU); ctx.fill();
        continue;
      }
      const fade = z.duration < 0.6 ? Math.max(0, z.duration / 0.6) : 1;
      const base = z.style === 'roots' ? 0.2 : 0.14;
      const g = ctx.createRadialGradient(z.x, z.y, z.r * 0.2, z.x, z.y, z.r);
      g.addColorStop(0, hexToRgba(c, base * 0.4 * fade)); g.addColorStop(1, hexToRgba(c, base * 1.6 * fade));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = hexToRgba(c, 0.75 * fade); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.stroke();
      if (z.style === 'briar' || z.style === 'roots' || z.style === 'grove') {
        ctx.strokeStyle = hexToRgba('#2f7a3d', 0.9 * fade); ctx.lineWidth = 2.5;
        const n = z.style === 'grove' ? 22 : 12;
        for (let i = 0; i < n; i++) {
          const an = (i / n) * TAU + z.id;
          const rr = z.r * (0.25 + 0.7 * ((i * 37) % 10) / 10);
          const x = z.x + Math.cos(an) * rr; const y = z.y + Math.sin(an) * rr;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(an + 1) * 16, y + Math.sin(an + 1) * 16);
          ctx.lineTo(x + Math.cos(an - 0.3) * 24, y + Math.sin(an - 0.3) * 24); ctx.stroke();
        }
      }
      if (z.style === 'aura') {
        ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(t * 1.4);
        ctx.setLineDash([16, 16]); ctx.strokeStyle = hexToRgba('#fff2b8', 0.8 * fade); ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, z.r * 0.8, 0, TAU); ctx.stroke(); ctx.restore();
      }
    }
  }

  drawProjectiles(match) {
    const ctx = this.ctx;
    for (const p of match.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.dy, p.dx));
      ctx.shadowColor = p.color; ctx.shadowBlur = 14;
      if (p.style === 'crescent') {
        ctx.strokeStyle = '#f2ecff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(-6, 0, p.radius * 1.3, -1.2, 1.2); ctx.stroke();
        ctx.strokeStyle = p.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(-10, 0, p.radius * 1.5, -1.0, 1.0); ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.ellipse(0, 0, p.radius * 1.9, p.radius * 0.85, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(p.radius * 0.4, 0, p.radius * 0.9, p.radius * 0.4, 0, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  drawFx(fx) {
    const ctx = this.ctx;
    for (const s of fx.slashes) {
      const k = s.life / s.max;
      ctx.strokeStyle = hexToRgba(s.color, 0.85 * k);
      ctx.lineWidth = 8 * k + 2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (1.05 - 0.2 * k), s.a - s.arc / 2, s.a + s.arc / 2); ctx.stroke();
    }
    for (const r of fx.rings) {
      const k = 1 - r.life / r.max;
      const rad = r.r * (r.from + (1 - r.from) * k);
      ctx.strokeStyle = hexToRgba(r.color, (1 - k) * 0.9);
      ctx.lineWidth = r.width * (1 - k * 0.6);
      ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of fx.particles) {
      const k = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * k), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawFloaters(fx) {
    const ctx = this.ctx;
    const s = Math.max(1, 0.8 / this.camera.zoomCss);
    ctx.textAlign = 'center';
    for (const f of fx.floaters) {
      const k = f.life / f.max;
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.font = `800 ${f.size * s}px system-ui, sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  /** Screen-space overlays: vignette, low-health pulse and the off-screen Relic pointer. */
  drawScreenOverlays(match) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = this.cssW;
    const h = this.cssH;
    if (!this.vignette) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
      g.addColorStop(0, 'rgba(5,3,15,0)'); g.addColorStop(1, 'rgba(5,3,15,0.65)');
      this.vignette = g;
    }
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, w, h);

    const p = match.player;
    if (p.alive && p.hp / p.maxHp < 0.3) {
      const a = 0.18 + 0.12 * Math.sin(this.time * 6);
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,0,40,${a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    if (!p.alive) { ctx.fillStyle = 'rgba(10,5,25,0.45)'; ctx.fillRect(0, 0, w, h); }

    // Relic pointer when the circle is off-screen
    const cam = this.camera;
    const sx = (match.relic.x - cam.x) * cam.zoomCss + w / 2;
    const sy = (match.relic.y - cam.y) * cam.zoomCss + h / 2;
    const m = 46;
    if (sx < m || sx > w - m || sy < m || sy > h - m) {
      const ang = Math.atan2(sy - h / 2, sx - w / 2);
      const ex = clamp(w / 2 + Math.cos(ang) * w, m, w - m);
      const ey = clamp(h / 2 + Math.sin(ang) * h, m + 40, h - m);
      ctx.save();
      ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(255,220,130,0.9)'; ctx.shadowColor = '#ffd978'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -11); ctx.lineTo(-4, 0); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /* ---------------- menu backdrop ---------------- */

  renderBackdrop(dt) {
    this.time += dt;
    const ctx = this.ctx;
    const cam = this.camera;
    cam.zoomCss = clamp(Math.max(this.cssH / 560, this.cssW / 1100), 0.5, 2);
    cam.x = Math.sin(this.time * 0.05) * 280;
    cam.y = Math.cos(this.time * 0.04) * 120;
    this.beginWorld(null);
    this.drawCache();
    const fake = { relic: { x: 0, y: 0, radius: this.arena.relic.zoneRadius, progress: [0, 0], status: 'idle' } };
    this.drawRelicZone(fake);
    this.drawRelicCrystal(fake);
    // drifting embers
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 40; i++) {
      const ph = (this.time * (0.03 + (i % 7) * 0.008) + i * 0.137) % 1;
      const x = ((i * 193) % 2200) - 1100 + Math.sin(this.time + i) * 30;
      const y = 700 - ph * 1400;
      ctx.fillStyle = `rgba(255,${180 + (i % 5) * 15},110,${(1 - ph) * 0.6})`;
      ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = 'rgba(8,5,22,0.55)';
    ctx.fillRect(0, 0, this.cssW, this.cssH);
  }

  /* ---------------- minimap ---------------- */

  drawMinimap(canvas, match) {
    const g = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const a = this.arena;
    const sx = w / (a.halfW * 2);
    const sy = h / (a.halfH * 2);
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(14,10,36,0.85)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(232,201,132,0.8)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    const X = (x) => (x + a.halfW) * sx;
    const Y = (y) => (y + a.halfH) * sy;
    for (const wd of a.wards) {
      g.fillStyle = wd.team === 0 ? 'rgba(89,216,255,0.3)' : 'rgba(255,90,118,0.3)';
      g.beginPath(); g.arc(X(wd.x), Y(wd.y), wd.radius * sx, 0, TAU); g.fill();
    }
    g.fillStyle = 'rgba(90,80,130,0.9)';
    for (const o of a.obstacles) { g.beginPath(); g.arc(X(o.x), Y(o.y), Math.max(2, o.r * sx), 0, TAU); g.fill(); }
    const r = match.relic;
    const st = r.status;
    g.strokeStyle = st === 'attuning-player' ? '#59d8ff' : st === 'attuning-enemy' ? '#ff5a76' : st === 'contested' ? '#ffaa46' : '#ffd978';
    g.lineWidth = 2; g.beginPath(); g.arc(X(r.x), Y(r.y), r.radius * sx, 0, TAU); g.stroke();
    g.fillStyle = '#fff3c4'; g.beginPath(); g.arc(X(r.x), Y(r.y), 3, 0, TAU); g.fill();
    for (const u of match.units) {
      if (!u.alive) continue;
      if (u.team !== match.player.team && u.status.some((s) => s.type === 'stealth')) continue;
      g.fillStyle = TEAM_COLORS[u.team];
      g.beginPath(); g.arc(X(u.x), Y(u.y), u.isPlayer ? 5 : 4, 0, TAU); g.fill();
      if (u.isPlayer) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); }
    }
  }
}
