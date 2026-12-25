/**
 * Canvas 2D renderer. Draws the arena (pre-rendered once into an offscreen
 * canvas), the Astral Relic, zones, projectiles, champions and effects.
 * The camera always shows ~720 world units vertically so combat looks the
 * same on phones, tablets and desktops.
 */

import { TAU, clamp, hexToRgba, lerp } from '../core/util.js';
import { drawUnit, drawUnitHud, TEAM_COLORS } from './champion-art.js';
import { buildRealmCache, drawObstacle, drawTerrainFx, drawAmbient, resolveTheme } from './realm-art.js';

const CACHE_SCALE = 1.25;
const CACHE_MARGIN = 260;
const CACHE_MAX_PIXELS = 9e6; // keeps iOS Safari happy
const VIEW_HEIGHT = 720;

const hash1 = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** hexToRgba that tolerates non-#rrggbb colours. */
const col = (c, a) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? hexToRgba(c, a) : `rgba(255,255,255,${a})`);

/* ---------------- zone styles added for realm mechanics and champion abilities ---------------- */

const SPECIAL_ZONES = new Set(['strike', 'vent', 'sunburst', 'trap', 'flame', 'lattice', 'storm', 'tide', 'choir', 'slam', 'forge', 'salvo']);
const ZONE_DEFAULT_COLOR = {
  strike: '#bfeaff', vent: '#ff6a2a', sunburst: '#ffd978', trap: '#ff7a3a', flame: '#ff8a3a', lattice: '#9fe8ff', storm: '#6f86b8',
  tide: '#6fd8ff', choir: '#ffd978', slam: '#c9c2ba', forge: '#ff7a2a', salvo: '#ffcf6a',
};

function flameTongue(ctx, x, y, w, h, sway, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.5, y - h * 0.55, x + sway, y - h);
  ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.5, x + w, y);
  ctx.closePath(); ctx.fill();
}

function jaggedPath(ctx, x1, y1, x2, y2, seed, amp, step) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const n = Math.max(2, Math.round(len / step));
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  ctx.moveTo(x1, y1);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const o = (hash1(seed + i * 7.3) - 0.5) * 2 * amp;
    ctx.lineTo(x1 + (x2 - x1) * t + nx * o, y1 + (y2 - y1) * t + ny * o);
  }
  ctx.lineTo(x2, y2);
}

function telegraphDisc(ctx, z, p, c, t) {
  const pulse = 0.5 + 0.5 * Math.sin(t * 10);
  ctx.fillStyle = col(c, 0.1 + 0.16 * p);
  ctx.strokeStyle = col(c, 0.55 + 0.4 * pulse * p + 0.2); ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col(c, 0.26);
  ctx.beginPath(); ctx.arc(z.x, z.y, z.r * p, 0, TAU); ctx.fill();
}

function drawSpecialZone(ctx, z, match, t) {
  const c = z.color || ZONE_DEFAULT_COLOR[z.style] || '#ffffff';
  const seed = (z.id !== undefined ? z.id : z.x * 0.13 + z.y * 0.07) * 1.7;
  const delay = z.delay || 0;
  const p = delay > 0 ? 1 - delay / (z.maxDelay || 1) : 1;
  const dur = z.duration === undefined ? 1 : z.duration;
  const k = z.maxDuration ? clamp(dur / z.maxDuration, 0, 1) : clamp(dur / 0.6, 0, 1);
  const fade = dur < 0.6 ? Math.max(0, dur / 0.6) : 1;
  const { x, y, r } = z;

  switch (z.style) {
    case 'strike': {
      if (delay > 0) {
        const fl = p > 0.75 ? 0.65 + 0.35 * Math.sin(t * 45) : 1;
        ctx.fillStyle = col('#bfeaff', (0.06 + 0.12 * p) * fl);
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = col('#e8fbff', 0.32 * fl);
        ctx.beginPath(); ctx.arc(x, y, r * p, 0, TAU); ctx.fill();
        ctx.strokeStyle = col('#e8fbff', 0.95 * fl); ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        ctx.strokeStyle = col('#7fd2ff', 0.8 * fl); ctx.lineWidth = 2;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + t * 2;
          ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78); ctx.lineTo(x + Math.cos(a) * r * 1.0, y + Math.sin(a) * r * 1.0); ctx.stroke();
        }
        return;
      }
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.15);
      g.addColorStop(0, `rgba(235,250,255,${0.85 * k})`); g.addColorStop(0.6, `rgba(120,200,255,${0.4 * k})`); g.addColorStop(1, 'rgba(120,200,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.15, 0, TAU); ctx.fill();
      const cw = r * (0.12 + 0.3 * k);
      const cg = ctx.createLinearGradient(x, y - 820, x, y);
      cg.addColorStop(0, 'rgba(190,230,255,0)'); cg.addColorStop(0.6, `rgba(160,215,255,${0.25 * k})`); cg.addColorStop(1, `rgba(225,248,255,${0.6 * k})`);
      ctx.fillStyle = cg; ctx.fillRect(x - cw, y - 820, cw * 2, 820);
      ctx.fillStyle = `rgba(255,255,255,${0.5 * k})`; ctx.fillRect(x - cw * 0.2, y - 820, cw * 0.4, 820);
      ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 3; ctx.lineJoin = 'round';
      ctx.beginPath(); jaggedPath(ctx, x + (hash1(seed) - 0.5) * 60, y - 760, x, y, seed + Math.floor(t * 30), 22, 34); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    case 'vent': {
      if (delay > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(t * (8 + 16 * p));
        ctx.fillStyle = col('#ff4a1a', 0.1 + 0.22 * p * (0.6 + 0.4 * pulse));
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * p);
        g.addColorStop(0, 'rgba(255,200,90,0.5)'); g.addColorStop(1, 'rgba(255,60,20,0.18)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * Math.max(0.05, p), 0, TAU); ctx.fill();
        ctx.strokeStyle = col(pulse > 0.5 ? '#ff7a2a' : '#ff3a2a', 0.95); ctx.lineWidth = 3 + 3 * pulse;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        ctx.setLineDash([10, 10]); ctx.strokeStyle = col('#ffd070', 0.7); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r * 0.62, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        return;
      }
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.2);
      g.addColorStop(0, `rgba(255,230,140,${0.8 * fade})`); g.addColorStop(0.5, `rgba(255,110,30,${0.45 * fade})`); g.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.2, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 9; i++) {
        const a = hash1(seed + i) * TAU; const d = Math.sqrt(hash1(seed + i * 3)) * r * 0.7;
        const h = (70 + 80 * hash1(seed + i * 5)) * (0.65 + 0.35 * Math.sin(t * 14 + i * 2)) * (0.4 + 0.6 * fade);
        const bx = x + Math.cos(a) * d; const by = y + Math.sin(a) * d * 0.7;
        flameTongue(ctx, bx, by, 16 + 10 * hash1(seed + i * 9), h, Math.sin(t * 9 + i) * 8, `rgba(255,${90 + 50 * hash1(seed + i) | 0},30,${0.75 * fade})`);
        flameTongue(ctx, bx, by, 8, h * 0.6, Math.sin(t * 9 + i) * 5, `rgba(255,225,140,${0.8 * fade})`);
      }
      return;
    }
    case 'sunburst': {
      if (delay > 0) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(255,230,150,${0.1 + 0.15 * p})`); g.addColorStop(1, `rgba(255,200,80,${0.2 + 0.15 * p})`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = col('#ffd978', 0.55); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        ctx.strokeStyle = col('#fff1b8', 0.95); ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(x, y, Math.max(4, r * p), 0, TAU); ctx.stroke();
        ctx.strokeStyle = col('#ffd978', 0.7); ctx.lineWidth = 2;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU + t * 0.8;
          ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * p * 0.7, y + Math.sin(a) * r * p * 0.7); ctx.lineTo(x + Math.cos(a) * r * p, y + Math.sin(a) * r * p); ctx.stroke();
        }
        return;
      }
      const e = 1 - k;
      ctx.fillStyle = col('#ffe9a0', 0.2 * k); ctx.beginPath(); ctx.arc(x, y, r * (1 + 0.2 * e), 0, TAU); ctx.fill();
      ctx.strokeStyle = col('#fff1b8', 0.9 * k); ctx.lineWidth = 8 * k + 2;
      ctx.beginPath(); ctx.arc(x, y, r * (1 + 0.35 * e), 0, TAU); ctx.stroke();
      return;
    }
    case 'trap': {
      const ally = match && match.player && z.team === match.player.team;
      const a = (ally ? 0.6 : 0.04) * (delay > 0 ? 0.5 : 1) * fade;
      const rr = clamp(r * 0.55, 12, 26);
      const fl = 0.8 + 0.2 * Math.sin(t * 7 + seed);
      ctx.strokeStyle = col('#ff7a3a', a * fl); ctx.fillStyle = col('#ff9b47', a * fl); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.stroke();
      for (let s = 0; s < 2; s++) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) { const an = (i / 3) * TAU + s * Math.PI - Math.PI / 2; const px = x + Math.cos(an) * rr; const py = y + Math.sin(an) * rr; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        ctx.closePath(); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
      return;
    }
    case 'flame': {
      if (delay > 0) { telegraphDisc(ctx, z, p, c, t); return; }
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,170,60,${0.34 * fade})`); g.addColorStop(1, `rgba(255,80,20,${0.14 * fade})`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      const n = Math.min(16, 6 + Math.floor(r / 10));
      for (let i = 0; i < n; i++) {
        const a = hash1(seed + i) * TAU; const d = Math.sqrt(hash1(seed + i * 3)) * r * 0.85;
        const h = (20 + 26 * hash1(seed + i * 5)) * (0.65 + 0.35 * Math.sin(t * 11 + i * 2.3)) * fade;
        const bx = x + Math.cos(a) * d; const by = y + Math.sin(a) * d * 0.8 + 6;
        flameTongue(ctx, bx, by, 8 + 5 * hash1(seed + i * 7), h, Math.sin(t * 8 + i) * 4, `rgba(255,${100 + 60 * hash1(seed + i) | 0},30,${0.85 * fade})`);
        flameTongue(ctx, bx, by, 4, h * 0.55, Math.sin(t * 8 + i) * 3, `rgba(255,230,150,${0.85 * fade})`);
      }
      ctx.strokeStyle = col('#ff8a3a', 0.5 * fade); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      return;
    }
    case 'lattice': {
      if (delay > 0) { telegraphDisc(ctx, z, p, c, t); return; }
      const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      g.addColorStop(0, `rgba(200,240,255,${0.18 * fade})`); g.addColorStop(1, `rgba(120,210,255,${0.3 * fade})`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = col('#c8f4ff', 0.85 * fade); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      const n = Math.min(14, 7 + Math.floor(r / 14));
      for (let i = 0; i < n; i++) {
        const a = hash1(seed + i) * TAU; const d = Math.sqrt(hash1(seed + i * 3)) * r * 0.82;
        const cx = x + Math.cos(a) * d; const cy = y + Math.sin(a) * d * 0.85; const h = 14 + 20 * hash1(seed + i * 5); const w = 5 + 4 * hash1(seed + i * 7);
        ctx.fillStyle = `rgba(110,190,235,${0.8 * fade})`; ctx.beginPath(); ctx.moveTo(cx, cy - h); ctx.lineTo(cx + w, cy); ctx.lineTo(cx, cy + h * 0.25); ctx.closePath(); ctx.fill();
        ctx.fillStyle = `rgba(225,248,255,${0.85 * fade})`; ctx.beginPath(); ctx.moveTo(cx, cy - h); ctx.lineTo(cx - w, cy); ctx.lineTo(cx, cy + h * 0.25); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.7 * fade})`; ctx.lineWidth = 1; ctx.stroke();
        if (Math.sin(t * 4 + i * 3) > 0.85) { ctx.fillStyle = '#fff'; ctx.fillRect(cx - 1.5, cy - h - 1.5, 3, 3); }
      }
      return;
    }
    case 'storm': {
      if (delay > 0) { telegraphDisc(ctx, z, p, c, t); return; }
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(14,18,36,${0.78 * fade})`); g.addColorStop(0.7, `rgba(30,40,70,${0.5 * fade})`); g.addColorStop(1, 'rgba(30,40,70,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a0 = t * 1.4 + (i / 3) * TAU;
        ctx.strokeStyle = `rgba(110,130,180,${0.55 * fade})`; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.arc(x, y, r * 0.62, a0, a0 + 1.5); ctx.stroke();
        ctx.strokeStyle = `rgba(170,190,230,${0.4 * fade})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, r * 0.35, -a0 * 1.3, -a0 * 1.3 + 1.1); ctx.stroke();
      }
      ctx.lineCap = 'butt';
      const slot = Math.floor(t * 12 + seed);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(225,245,255,${0.95 * fade})`; ctx.lineWidth = 2;
      for (let j = 0; j < 2; j++) {
        if (hash1(slot * 1.3 + j * 17 + seed) < 0.55) continue;
        const a = hash1(slot + j * 5 + seed) * TAU; const d = r * 0.6 * hash1(slot * 2 + j);
        const bx = x + Math.cos(a) * d; const by = y + Math.sin(a) * d;
        ctx.beginPath(); jaggedPath(ctx, bx - 10, by - 30, bx + 8, by + 20, seed + slot + j, 8, 12); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = col('#8fa4d8', 0.6 * fade); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      return;
    }
    case 'tide':
    case 'choir': {
      if (delay > 0) { telegraphDisc(ctx, z, p, c, t); return; }
      const choir = z.style === 'choir';
      const n = choir ? 4 : 3;
      ctx.fillStyle = col(choir ? '#8ff5ea' : '#6fd8ff', (choir ? 0.12 : 0.1) * fade);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      for (let i = 0; i < n; i++) {
        const ph = (t * (choir ? 0.5 : 0.7) + i / n) % 1;
        const rad = r * (0.2 + 0.8 * ph);
        const cc = choir ? (i % 2 ? '#ffd978' : '#8ff5ea') : (z.color || '#6fd8ff');
        ctx.strokeStyle = col(cc, (1 - ph) * 0.85 * fade); ctx.lineWidth = choir ? 5 : 3.5;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.stroke();
      }
      ctx.strokeStyle = col(choir ? '#ffe9a0' : '#9fe8ff', 0.6 * fade); ctx.lineWidth = choir ? 3.5 : 2.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      if (choir) {
        for (let i = 0; i < 6; i++) {
          const a = t * 0.9 + (i / 6) * TAU; const nx = x + Math.cos(a) * r * 0.75; const ny = y + Math.sin(a) * r * 0.75;
          ctx.fillStyle = col(i % 2 ? '#ffd978' : '#8ff5ea', 0.9 * fade);
          ctx.beginPath(); ctx.ellipse(nx, ny, 5, 3.6, -0.4, 0, TAU); ctx.fill();
          ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(nx + 4, ny - 1); ctx.lineTo(nx + 4, ny - 14); ctx.stroke();
        }
      }
      return;
    }
    case 'slam':
    case 'forge': {
      const forge = z.style === 'forge';
      if (delay > 0) {
        telegraphDisc(ctx, z, p, forge ? '#ff7a2a' : '#c9c2ba', t);
        ctx.setLineDash([12, 10]); ctx.strokeStyle = col(forge ? '#ffd070' : '#ff9b47', 0.8); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        return;
      }
      const e = 1 - k;
      const rad = r * (0.25 + 0.75 * Math.min(1, e * 2.2));
      ctx.fillStyle = col(forge ? '#ff7a2a' : '#8a8078', 0.2 * k); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = col(forge ? '#ffb060' : '#e0d8cf', 0.9 * k); ctx.lineWidth = 10 * k + 2;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.stroke();
      ctx.strokeStyle = col(forge ? '#ff5a1a' : '#ff9b47', 0.8 * k); ctx.lineWidth = 4 * k + 1;
      ctx.beginPath(); ctx.arc(x, y, rad * 0.82, 0, TAU); ctx.stroke();
      ctx.fillStyle = col(forge ? '#ffd070' : '#ffb870', k);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + seed; ctx.beginPath(); ctx.arc(x + Math.cos(a) * rad * 1.05, y + Math.sin(a) * rad * 1.05, 2.4, 0, TAU); ctx.fill(); }
      return;
    }
    case 'salvo': {
      if (delay > 0) { telegraphDisc(ctx, z, p, c, t); return; }
      const ta = z.age !== undefined ? z.age : t;
      ctx.strokeStyle = col(c, 0.35 * fade); ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      ctx.fillStyle = col(c, 0.07 * fade); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 16; i++) {
        const ph = (ta * 1.7 + hash1(seed + i)) % 1;
        const a = hash1(seed + i * 3) * TAU; const d = Math.sqrt(hash1(seed + i * 5)) * r * 0.88;
        const bx = x + Math.cos(a) * d; const by = y + Math.sin(a) * d;
        if (ph < 0.45) {
          const f = 1 - ph / 0.45;
          const hx = bx + 50 * f; const hy = by - 300 * f;
          ctx.strokeStyle = col(c, 0.85 * fade); ctx.lineWidth = 2.5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(hx + 22, hy - 130); ctx.lineTo(hx, hy); ctx.stroke();
          ctx.fillStyle = `rgba(255,255,255,${0.9 * fade})`; ctx.beginPath(); ctx.arc(hx, hy, 2.6, 0, TAU); ctx.fill();
        } else {
          const q = (ph - 0.45) / 0.55;
          ctx.strokeStyle = col(c, (1 - q) * 0.9 * fade); ctx.lineWidth = 2.5 * (1 - q) + 0.5;
          ctx.beginPath(); ctx.arc(bx, by, 5 + 17 * q, 0, TAU); ctx.stroke();
          ctx.fillStyle = `rgba(255,240,200,${(1 - q) * 0.7 * fade})`; ctx.beginPath(); ctx.arc(bx, by, 4 * (1 - q) + 1, 0, TAU); ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
      return;
    }
    default:
  }
}

/* ---------------- projectile styles ---------------- */

const PROJECTILE_ART = {
  ember(ctx, p, t) {
    const r = p.radius;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = col(p.color, 0.7 - i * 0.12);
      ctx.beginPath(); ctx.arc(-r * (1.5 + i * 1.3), Math.sin(t * 30 + i * 2 + p.x * 0.1) * r * 0.8, Math.max(0.8, r * (0.5 - i * 0.07)), 0, TAU); ctx.fill();
    }
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.7, r * 0.9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.ellipse(r * 0.2, 0, r * 1.1, r * 0.55, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 0.5, 0, r * 0.38, 0, TAU); ctx.fill();
  },
  arrow(ctx, p) {
    const r = p.radius; const L = r * 7;
    ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(2.2, r * 0.55); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(r * 1.2, 0); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, r * 0.2);
    ctx.beginPath(); ctx.moveTo(-L * 0.6, 0); ctx.lineTo(r * 1.2, 0); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(r * 2.9, 0); ctx.lineTo(r * 0.7, -r * 1.0); ctx.lineTo(r * 1.1, 0); ctx.lineTo(r * 0.7, r * 1.0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = p.color;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-L, 0); ctx.lineTo(-L - r * 1.3, s * r * 1.1); ctx.lineTo(-L + r * 1.3, s * r * 0.3); ctx.lineTo(-L + r * 1.6, 0); ctx.closePath(); ctx.fill(); }
    ctx.lineCap = 'butt';
  },
  orb(ctx, p, t) {
    const r = p.radius;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.6);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, p.color); g.addColorStop(1, col(p.color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, TAU); ctx.fill();
    const slot = Math.floor(t * 22);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const a = hash1(slot * 3.1 + i * 7 + p.x * 0.01) * TAU;
      ctx.beginPath(); jaggedPath(ctx, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, Math.cos(a) * r * 2.3, Math.sin(a) * r * 2.3, slot + i, r * 0.4, r * 0.7); ctx.stroke();
    }
    const oa = t * 14 + p.x * 0.02;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(Math.cos(oa) * r * 2, Math.sin(oa) * r * 2, Math.max(1.5, r * 0.28), 0, TAU); ctx.fill();
  },
  droplet(ctx, p) {
    const r = p.radius;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = col(p.color, 0.55 - i * 0.15); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(-r * (2.4 + i * 1.8), 0, r * (0.35 + i * 0.12), r * (0.8 + i * 0.4), 0, 0, TAU); ctx.stroke();
    }
    const g = ctx.createLinearGradient(-r * 1.4, 0, r * 2.6, 0);
    g.addColorStop(0, p.color); g.addColorStop(1, '#e8fffb');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(r * 2.8, 0);
    ctx.bezierCurveTo(r * 1.2, -r * 1.35, -r * 1.5, -r * 1.35, -r * 1.5, 0);
    ctx.bezierCurveTo(-r * 1.5, r * 1.35, r * 1.2, r * 1.35, r * 2.8, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(r * 0.4, -r * 0.4, r * 0.7, r * 0.2, -0.15, 0, TAU); ctx.fill();
  },
  chain(ctx, p) {
    const r = p.radius;
    ctx.fillStyle = '#aeb4bd'; ctx.strokeStyle = '#3a3e46'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(r * 2.4, 0); ctx.lineTo(r * 0.2, -r * 1.2); ctx.lineTo(-r * 0.9, 0); ctx.lineTo(r * 0.2, r * 1.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#d7dbe2'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-r * 0.2, 0, r * 0.9, 2.2, TAU - 2.2, true); ctx.stroke();
    ctx.fillStyle = '#ffb870'; ctx.beginPath(); ctx.arc(r * 0.6, 0, r * 0.35, 0, TAU); ctx.fill();
  },
  wave(ctx, p) {
    const r = p.radius;
    ctx.lineCap = 'round';
    ctx.strokeStyle = col(p.color, 0.35); ctx.lineWidth = r * 2.6;
    ctx.beginPath(); ctx.arc(-r * 2.6, 0, r * 3.8, -0.95, 0.95); ctx.stroke();
    ctx.strokeStyle = p.color; ctx.lineWidth = r * 1.2;
    ctx.beginPath(); ctx.arc(-r * 2.6, 0, r * 3.8, -0.95, 0.95); ctx.stroke();
    ctx.strokeStyle = '#e8fcff'; ctx.lineWidth = r * 0.45;
    ctx.beginPath(); ctx.arc(-r * 2.6, 0, r * 3.9, -0.9, 0.9); ctx.stroke();
    ctx.fillStyle = '#fff';
    for (let i = -2; i <= 2; i++) { const a = i * 0.4; ctx.beginPath(); ctx.arc(-r * 2.6 + Math.cos(a) * r * 4.3, Math.sin(a) * r * 4.3, r * 0.22, 0, TAU); ctx.fill(); }
    ctx.lineCap = 'butt';
  },
};

function drawChainLine(ctx, p) {
  const dx = p.x - p.src.x; const dy = p.y - p.src.y; const len = Math.hypot(dx, dy);
  if (len < 6) return;
  const n = Math.max(2, Math.floor(len / 13)); const an = Math.atan2(dy, dx);
  ctx.strokeStyle = '#9ea4ae'; ctx.lineWidth = 2.6;
  for (let i = 1; i < n; i++) {
    const u = i / n;
    ctx.save(); ctx.translate(p.src.x + dx * u, p.src.y + dy * u); ctx.rotate(an);
    ctx.beginPath(); ctx.ellipse(0, 0, 6.5, i % 2 ? 3.6 : 2, 0, 0, TAU); ctx.stroke(); ctx.restore();
  }
}

export class Renderer {
  constructor(canvas, arena) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.arena = null;
    this.theme = null;
    this.dpr = 1;
    this.cssW = 0;
    this.cssH = 0;
    this.camera = { x: 0, y: 0, zoomCss: 1 };
    this.time = 0;
    this.cache = null;
    this.vignette = null;
    this.lowQuality = false;
    this.setArena(arena);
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

  /** Switches to another arena (from realms.js) and rebuilds the cached background. Call once per match start. */
  setArena(arena) {
    this.arena = arena;
    this.theme = resolveTheme(arena);
    this.vignette = null;
    this.buildArenaCache();
  }

  buildArenaCache() {
    const a = this.arena;
    const W = (a.halfW + CACHE_MARGIN) * 2;
    const H = (a.halfH + CACHE_MARGIN) * 2;
    const scale = Math.min(CACHE_SCALE, Math.sqrt(CACHE_MAX_PIXELS / (W * H)));
    const pw = Math.round(W * scale);
    const ph = Math.round(H * scale);
    let cv = this.cache;
    if (!cv || cv.width !== pw || cv.height !== ph) {
      if (cv) { cv.width = 1; cv.height = 1; } // release the old bitmap promptly
      cv = document.createElement('canvas');
      cv.width = pw;
      cv.height = ph;
    }
    const g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    g.scale(pw / W, ph / H);
    g.translate(W / 2, H / 2);
    buildRealmCache(g, a, W, H, CACHE_MARGIN);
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
    drawTerrainFx(ctx, this.arena, match, this.time);
    this.drawZones(match);
    this.drawRelicZone(match);
    this.drawObstacles();
    this.drawRelicCrystal(match);
    this.drawProjectiles(match);

    const viewer = match.player.team;
    const sorted = match.units.filter((u) => u.alive).sort((a, b) => a.y - b.y);
    for (const u of sorted) drawUnit(ctx, u, this.time, viewer);
    drawAmbient(ctx, this.arena, this.time, this.camera, this.cssW, this.cssH);
    this.drawFx(fx);
    for (const u of sorted) drawUnitHud(ctx, u, this.camera.zoomCss, viewer);
    this.drawFloaters(fx);
    this.drawScreenOverlays(match);
  }

  /* ---------------- world layers ---------------- */

  drawObstacles() {
    const ctx = this.ctx;
    for (const o of this.arena.obstacles) drawObstacle(ctx, o, this.theme, this.time);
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
      if (SPECIAL_ZONES.has(z.style)) {
        drawSpecialZone(ctx, z, match, t);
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
      if (p.style === 'chain' && p.src) drawChainLine(ctx, p);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.dy, p.dx));
      ctx.shadowColor = p.color; ctx.shadowBlur = 14;
      if (PROJECTILE_ART[p.style]) {
        PROJECTILE_ART[p.style](ctx, p, this.time);
      } else if (p.style === 'crescent') {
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

  drawBolt(b) {
    const ctx = this.ctx;
    const pts = b.pts;
    if (!pts || pts.length < 2) return;
    const k = clamp(b.life / (b.max || 1), 0, 1);
    const frame = Math.floor(b.life * 40);
    const seed = pts[0].x * 7.1 + pts[0].y * 3.3 + frame * 1.93;
    ctx.beginPath();
    for (let i = 0; i < pts.length - 1; i++) {
      jaggedPath(ctx, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, seed + i * 13.7, Math.min(16, 5 + 10 * k), 22);
    }
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = b.color || '#bfeaff'; ctx.shadowBlur = 16;
    ctx.strokeStyle = col(b.color || '#bfeaff', 0.6 * k); ctx.lineWidth = 8 * k + 2; ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 2.2 * k + 0.8; ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'butt';
  }

  drawFx(fx) {
    const ctx = this.ctx;
    if (fx.bolts) for (const b of fx.bolts) this.drawBolt(b);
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
    const rel = this.arena.relic;
    const fake = { relic: { x: rel.x, y: rel.y, radius: rel.zoneRadius, progress: [0, 0], status: 'idle' }, zones: [] };
    drawTerrainFx(ctx, this.arena, fake, this.time);
    this.drawRelicZone(fake);
    this.drawObstacles();
    this.drawRelicCrystal(fake);
    drawAmbient(ctx, this.arena, this.time, cam, this.cssW, this.cssH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = col(this.theme.void[2], 0.55);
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
    const th = this.theme;
    g.fillStyle = col(th.void[1], 0.9); g.fillRect(0, 0, w, h);
    g.fillStyle = col(th.floor[1], 0.75); g.fillRect(3, 3, w - 6, h - 6);
    g.strokeStyle = col(th.rim[1], 0.8); g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
    const X = (x) => (x + a.halfW) * sx;
    const Y = (y) => (y + a.halfH) * sy;
    for (const wd of a.wards) {
      g.fillStyle = wd.team === 0 ? 'rgba(89,216,255,0.3)' : 'rgba(255,90,118,0.3)';
      g.beginPath(); g.arc(X(wd.x), Y(wd.y), wd.radius * sx, 0, TAU); g.fill();
    }
    const TERRAIN_COL = { lava: 'rgba(255,128,32,0.95)', bramble: 'rgba(32,92,40,0.95)', bloom: 'rgba(255,130,200,0.8)', mist: 'rgba(225,232,255,0.4)', current: 'rgba(80,224,210,0.55)', vent: 'rgba(224,56,40,0.9)' };
    for (const tr of a.terrain || []) {
      const tx = X(tr.x); const ty = Y(tr.y); const tr2 = Math.max(3, tr.r * sx);
      g.fillStyle = TERRAIN_COL[tr.type] || 'rgba(200,200,200,0.3)';
      g.beginPath(); g.arc(tx, ty, tr2, 0, TAU); g.fill();
      if (tr.type === 'lava') { g.strokeStyle = '#ffd070'; g.lineWidth = 1; g.stroke(); }
      if (tr.type === 'current') {
        g.strokeStyle = 'rgba(220,255,250,0.9)'; g.lineWidth = 1.4;
        if (tr.swirl) { const d = tr.swirl > 0 ? 1 : -1; g.beginPath(); g.arc(tx, ty, tr2 * 0.55, 0, TAU * 0.75 * d, d < 0); g.stroke(); } else {
          const l = Math.hypot(tr.vx || 0, tr.vy || 0) || 1; const dx = (tr.vx || 0) / l; const dy = (tr.vy || 0) / l;
          g.beginPath(); g.moveTo(tx - dx * tr2 * 0.6, ty - dy * tr2 * 0.6); g.lineTo(tx + dx * tr2 * 0.6, ty + dy * tr2 * 0.6);
          g.lineTo(tx + dx * tr2 * 0.6 - dx * 3 + dy * 3, ty + dy * tr2 * 0.6 - dy * 3 - dx * 3); g.stroke();
        }
      }
    }
    const OBST_COL = { pillar: '#5a5080', stone: '#6a76a8', tree: '#2f7a3a', basalt: '#2a2230', spire: '#7fd8ff', coral: '#ff7fae', anvil: '#7a7068' };
    for (const o of a.obstacles) {
      g.fillStyle = OBST_COL[o.kind] || 'rgba(90,80,130,0.9)';
      g.beginPath(); g.arc(X(o.x), Y(o.y), Math.max(2, o.r * sx), 0, TAU); g.fill();
      if (o.kind === 'basalt') { g.strokeStyle = '#ff8a4c'; g.lineWidth = 1; g.stroke(); }
    }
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
