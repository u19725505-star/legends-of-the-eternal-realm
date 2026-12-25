/**
 * Procedural Canvas 2D art for the seven realms.
 *
 * Static art (void, floor, rim, wards, Relic engravings, terrain bases) is drawn once by
 * `buildRealmCache` into an offscreen canvas owned by the Renderer. Everything that moves
 * (obstacles, terrain overlays, ambient particles) is drawn per frame by light-weight
 * functions that avoid shadowBlur and allocate almost nothing.
 *
 * Exports
 *   buildRealmCache(g, arena, W, H, margin)   static background into a translated/scaled ctx
 *   drawObstacle(ctx, o, theme, t)            pillar|stone|tree|basalt|spire|coral|anvil
 *   drawTerrainFx(ctx, arena, match, t)       animated terrain overlays (world space)
 *   drawAmbient(ctx, arena, t, camera, cssW, cssH)   foreground particles (world space)
 *   drawRealmPreview(canvas, realm)           thumbnail for realm-select cards
 *   resolveTheme(arena)                       theme object for an arena (arena.theme or via realms.js)
 *
 * All static art uses createRng with fixed seeds, so every realm always looks the same.
 */

import { TAU, clamp, createRng, hexToRgba as rgba } from '../core/util.js';
import { REALMS } from '../data/realms.js';

const PI = Math.PI;
const sin = Math.sin;
const cos = Math.cos;
const frac = (v) => v - Math.floor(v);
const hash = (n) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const wrapv = (v, m) => ((v % m) + m) % m;
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/* ====================================================================== */
/* theme + shape helpers                                                  */
/* ====================================================================== */

const themeCache = new WeakMap();

/** The visual theme of an arena (arena.theme, else looked up in realms.js). */
export function resolveTheme(arena) {
  if (!arena) return REALMS[0].theme;
  if (arena.theme) return arena.theme;
  let th = themeCache.get(arena);
  if (!th) {
    const r = REALMS.find((x) => x.arena === arena) || REALMS.find((x) => x.arena.id === arena.id) || REALMS[0];
    th = r.theme;
    themeCache.set(arena, th);
  }
  return th;
}

function shapePoints(shape, hw, hh, seed) {
  if (shape === 'round') {
    const pts = [];
    const n = 120;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const c = cos(a);
      const s = sin(a);
      const k = Math.pow(Math.pow(Math.abs(c), 3) + Math.pow(Math.abs(s), 3), -1 / 3) * 1.04;
      pts.push([c * k * hw, s * k * hh]);
    }
    return pts;
  }
  if (shape === 'rect') return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const ch = shape === 'ragged' ? 90 : 110;
  const base = [[-hw + ch, -hh], [hw - ch, -hh], [hw, -hh + ch], [hw, hh - ch], [hw - ch, hh], [-hw + ch, hh], [-hw, hh - ch], [-hw, -hh + ch]];
  if (shape !== 'ragged') return base;
  const rng = createRng(seed);
  const out = [];
  for (let i = 0; i < base.length; i++) {
    const [x1, y1] = base[i];
    const [x2, y2] = base[(i + 1) % base.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.round(len / 70));
    const nx = (y2 - y1) / len;
    const ny = -(x2 - x1) / len;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const o = rng.range(-8, 44) * (k % 2 ? 0.5 : 1);
      out.push([x1 + (x2 - x1) * t + nx * o, y1 + (y2 - y1) * t + ny * o]);
    }
  }
  return out;
}

function makePerimeter(pts) {
  const n = pts.length;
  const cum = [0];
  for (let i = 0; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    cum.push(cum[i] + Math.hypot(x2 - x1, y2 - y1));
  }
  const total = cum[n];
  return (u) => {
    const d = frac(u) * total;
    let i = 0;
    while (i < n - 1 && cum[i + 1] < d) i++;
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    const len = cum[i + 1] - cum[i] || 1;
    const t = (d - cum[i]) / len;
    return { x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, nx: (y2 - y1) / len, ny: -(x2 - x1) / len };
  };
}

function makeCtx(g, arena, W, H, margin, seed) {
  const th = resolveTheme(arena);
  const hw = arena.halfW;
  const hh = arena.halfH;
  const pts = shapePoints(th.shape, hw, hh, seed + 11);
  const c = {
    g, a: arena, th, W, H, margin, hw, hh, pts, rng: createRng(seed),
    perim: makePerimeter(pts),
    trace(dx = 0, dy = 0) {
      g.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i) g.lineTo(pts[i][0] + dx, pts[i][1] + dy); else g.moveTo(pts[i][0] + dx, pts[i][1] + dy);
      }
      g.closePath();
    },
  };
  return c;
}

/* ====================================================================== */
/* generic drawing helpers                                                */
/* ====================================================================== */

function glowDisc(g, x, y, r, col, a0 = 0.3, a1 = 0) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(col, a0)); gr.addColorStop(1, rgba(col, a1));
  g.fillStyle = gr;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

function glowRgb(g, x, y, r, c3, a0 = 0.3) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${c3},${a0})`); gr.addColorStop(1, `rgba(${c3},0)`);
  g.fillStyle = gr;
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}

function polyPath(g, pts) {
  g.beginPath();
  for (let i = 0; i < pts.length; i++) { if (i) g.lineTo(pts[i][0], pts[i][1]); else g.moveTo(pts[i][0], pts[i][1]); }
  g.closePath();
}

function blobPath(g, x, y, r, rng, n = 12, var_ = 0.25) {
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const rr = r * (1 - var_ + var_ * 2 * (i === n ? 0 : rng.next()));
    if (i === 0) g.moveTo(x + cos(a) * rr, y + sin(a) * rr);
    else g.lineTo(x + cos(a) * rr, y + sin(a) * rr);
  }
  g.closePath();
}

function jagged(g, x1, y1, x2, y2, rng, amp, step) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.round(len / step));
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  g.moveTo(x1, y1);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const o = rng.range(-amp, amp);
    g.lineTo(x1 + (x2 - x1) * t + nx * o, y1 + (y2 - y1) * t + ny * o);
  }
  g.lineTo(x2, y2);
}

function hexPath(g, x, y, r, rot = -PI / 2) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * TAU;
    if (i) g.lineTo(x + cos(a) * r, y + sin(a) * r); else g.moveTo(x + cos(a) * r, y + sin(a) * r);
  }
  g.closePath();
}

function gearPath(g, x, y, r, teeth, tooth, hole) {
  g.beginPath();
  const n = teeth * 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const rr = (i % 4 === 0 || i % 4 === 1) ? r + tooth : r;
    if (i) g.lineTo(x + cos(a) * rr, y + sin(a) * rr); else g.moveTo(x + cos(a) * rr, y + sin(a) * rr);
  }
  g.closePath();
  if (hole) { g.moveTo(x + hole, y); g.arc(x, y, hole, 0, TAU, true); }
}

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function dropShadow(ctx, x, y, rx, ry, a = 0.38) {
  ctx.fillStyle = `rgba(0,0,0,${a})`;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
}

/** A free spot on the floor that does not overlap obstacles, terrain, wards or the Relic. */
function freeSpot(c, rad, tries = 40, spread = 0.82) {
  const { a, hw, hh, rng } = c;
  for (let i = 0; i < tries; i++) {
    const x = rng.range(-hw, hw) * spread;
    const y = rng.range(-hh, hh) * spread;
    if (Math.hypot(x - a.relic.x, y - a.relic.y) < a.relic.zoneRadius + rad + 70) continue;
    let ok = true;
    for (const o of a.obstacles) if (Math.hypot(x - o.x, y - o.y) < o.r + rad + 24) { ok = false; break; }
    if (!ok) continue;
    for (const t of a.terrain || []) if (Math.hypot(x - t.x, y - t.y) < t.r + rad + 24) { ok = false; break; }
    if (!ok) continue;
    for (const w of a.wards) if (Math.hypot(x - w.x, y - w.y) < w.radius + rad + 30) { ok = false; break; }
    if (ok) return { x, y };
  }
  return null;
}

/* ---------------- shared builder pieces ---------------- */

function voidBase(c, { nebula = ['120,80,220'], nebA = 0.14, count = 4, stars = 300, starCol = '255,255,255', starMax = 0.8 } = {}) {
  const { g, th, W, H, rng } = c;
  const bg = g.createRadialGradient(0, 0, 100, 0, 0, Math.max(W, H) * 0.6);
  bg.addColorStop(0, th.void[0]); bg.addColorStop(0.6, th.void[1]); bg.addColorStop(1, th.void[2]);
  g.fillStyle = bg;
  g.fillRect(-W / 2, -H / 2, W, H);
  for (let i = 0; i < count; i++) {
    const x = rng.range(-W / 2, W / 2); const y = rng.range(-H / 2, H / 2);
    const n = g.createRadialGradient(x, y, 10, x, y, rng.range(200, 380));
    const hue = rng.pick(nebula);
    n.addColorStop(0, `rgba(${hue},${nebA})`); n.addColorStop(1, `rgba(${hue},0)`);
    g.fillStyle = n; g.fillRect(-W / 2, -H / 2, W, H);
  }
  for (let i = 0; i < stars; i++) {
    g.fillStyle = `rgba(${starCol},${rng.range(0.12, starMax)})`;
    const s = rng.range(0.5, 1.8);
    g.fillRect(rng.range(-W / 2, W / 2), rng.range(-H / 2, H / 2), s, s);
  }
}

/** Underside, edge glow, clip to the platform and the floor gradient. Caller must g.restore(). */
function platformBegin(c, { under, edge, glow, glowBlur = 46, lift = 26 }) {
  const { g, th, hw, hh } = c;
  g.save(); g.translate(0, lift); c.trace(); g.fillStyle = under; g.fill(); g.restore();
  g.save(); c.trace(); g.shadowColor = glow; g.shadowBlur = glowBlur; g.fillStyle = edge; g.fill(); g.restore();
  g.save();
  c.trace(); g.clip();
  const floor = g.createLinearGradient(-hw, -hh, hw, hh);
  floor.addColorStop(0, th.floor[0]); floor.addColorStop(0.5, th.floor[1]); floor.addColorStop(1, th.floor[2]);
  g.fillStyle = floor; g.fillRect(-hw - 120, -hh - 120, hw * 2 + 240, hh * 2 + 240);
}

function rimStroke(c, w1, w2, col1, col2) {
  const { g } = c;
  c.trace(); g.lineJoin = 'round';
  g.lineWidth = w1; g.strokeStyle = col1; g.stroke();
  g.lineWidth = w2; g.strokeStyle = col2; g.stroke();
}

function drawWards(c, { tick = 'line', ticks = 12, strong = 0.32 } = {}) {
  const { g, a } = c;
  for (const w of a.wards) {
    const col = w.team === 0 ? '89,216,255' : '255,90,118';
    const wg = g.createRadialGradient(w.x, w.y, 10, w.x, w.y, w.radius + 80);
    wg.addColorStop(0, `rgba(${col},${strong})`); wg.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = wg; g.fillRect(w.x - 300, w.y - 300, 600, 600);
    g.strokeStyle = `rgba(${col},0.5)`; g.fillStyle = `rgba(${col},0.55)`; g.lineWidth = 3;
    g.beginPath(); g.arc(w.x, w.y, w.radius, 0, TAU); g.stroke();
    g.beginPath(); g.arc(w.x, w.y, w.radius * 0.62, 0, TAU); g.stroke();
    for (let i = 0; i < ticks; i++) {
      const an = (i / ticks) * TAU;
      const x1 = w.x + cos(an) * w.radius * 0.68; const y1 = w.y + sin(an) * w.radius * 0.68;
      const x2 = w.x + cos(an) * w.radius * 0.94; const y2 = w.y + sin(an) * w.radius * 0.94;
      if (tick === 'dot') { g.beginPath(); g.arc((x1 + x2) / 2, (y1 + y2) / 2, 4, 0, TAU); g.fill(); } else if (tick === 'diamond') {
        const mx = (x1 + x2) / 2; const my = (y1 + y2) / 2;
        g.beginPath(); g.moveTo(mx + cos(an) * 10, my + sin(an) * 10); g.lineTo(mx - sin(an) * 5, my + cos(an) * 5);
        g.lineTo(mx - cos(an) * 10, my - sin(an) * 10); g.lineTo(mx + sin(an) * 5, my - cos(an) * 5); g.closePath(); g.fill();
      } else { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
    }
  }
}

function perimeterDecor(c, count, fn) {
  const { rng, perim } = c;
  for (let i = 0; i < count; i++) {
    const p = perim(rng.next());
    fn(p, i);
  }
}

/* ====================================================================== */
/* terrain static bases                                                   */
/* ====================================================================== */

function drawTerrainBases(c) {
  const { g, a } = c;
  for (const t of a.terrain || []) {
    const rng = createRng((Math.floor(t.x * 7 + t.y * 13 + t.r * 3) >>> 0) + 17);
    if (t.type === 'mist') {
      glowRgb(g, t.x, t.y, t.r * 1.1, '170,185,235', 0.1);
    } else if (t.type === 'bramble') {
      const d = g.createRadialGradient(t.x, t.y, t.r * 0.1, t.x, t.y, t.r * 1.05);
      d.addColorStop(0, 'rgba(14,10,6,0.78)'); d.addColorStop(0.75, 'rgba(18,28,12,0.7)'); d.addColorStop(1, 'rgba(18,28,12,0)');
      g.fillStyle = d; g.beginPath(); g.arc(t.x, t.y, t.r * 1.05, 0, TAU); g.fill();
      g.lineCap = 'round';
      for (let i = 0; i < 18; i++) {
        const a0 = rng.range(0, TAU); const r0 = t.r * rng.range(0.1, 0.9);
        const x0 = t.x + cos(a0) * r0; const y0 = t.y + sin(a0) * r0;
        const a1 = a0 + rng.range(-1.6, 1.6); const l = rng.range(50, 110);
        const x1 = x0 + cos(a1) * l; const y1 = y0 + sin(a1) * l;
        const mx = (x0 + x1) / 2 + rng.range(-34, 34); const my = (y0 + y1) / 2 + rng.range(-34, 34);
        g.strokeStyle = '#16260f'; g.lineWidth = 6;
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
        g.strokeStyle = '#3d6e2b'; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
      }
    } else if (t.type === 'bloom') {
      const d = g.createRadialGradient(t.x, t.y, 0, t.x, t.y, t.r * 1.15);
      d.addColorStop(0, 'rgba(255,170,215,0.42)'); d.addColorStop(0.55, 'rgba(160,250,180,0.26)'); d.addColorStop(1, 'rgba(140,242,160,0)');
      g.fillStyle = d; g.beginPath(); g.arc(t.x, t.y, t.r * 1.15, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,215,235,0.55)'; g.lineWidth = 2.5;
      g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(255,170,215,0.3)';
      for (let i = 0; i < 10; i++) {
        const an = (i / 10) * TAU;
        g.save(); g.translate(t.x + cos(an) * t.r * 0.72, t.y + sin(an) * t.r * 0.72); g.rotate(an);
        g.beginPath(); g.ellipse(0, 0, t.r * 0.2, t.r * 0.08, 0, 0, TAU); g.fill(); g.restore();
      }
    } else if (t.type === 'lava') {
      // cooled crust
      g.fillStyle = '#120807';
      blobPath(g, t.x, t.y, t.r + 26, rng, 16, 0.1); g.fill();
      g.strokeStyle = 'rgba(255,110,30,0.28)'; g.lineWidth = 10; g.stroke();
      const lg = g.createRadialGradient(t.x, t.y, t.r * 0.05, t.x, t.y, t.r);
      lg.addColorStop(0, '#ffe27a'); lg.addColorStop(0.35, '#ffa22e'); lg.addColorStop(0.8, '#e0521a'); lg.addColorStop(1, '#a52a0c');
      g.fillStyle = lg; g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.fill();
      g.strokeStyle = '#ff8a2a'; g.lineWidth = 7; g.stroke();
      g.strokeStyle = 'rgba(255,230,140,0.8)'; g.lineWidth = 2;
      g.beginPath(); g.arc(t.x, t.y, t.r - 6, 0, TAU); g.stroke();
      // darker cooling skin
      g.fillStyle = 'rgba(70,16,6,0.4)';
      for (let i = 0; i < 9; i++) {
        const an = rng.range(0, TAU); const rr = t.r * rng.range(0.1, 0.75);
        blobPath(g, t.x + cos(an) * rr, t.y + sin(an) * rr, rng.range(10, 24), rng, 8, 0.4); g.fill();
      }
    } else if (t.type === 'current') {
      const d = g.createRadialGradient(t.x, t.y, 0, t.x, t.y, t.r);
      d.addColorStop(0, 'rgba(10,90,120,0.32)'); d.addColorStop(0.8, 'rgba(30,150,170,0.22)'); d.addColorStop(1, 'rgba(120,255,240,0.3)');
      g.fillStyle = d; g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(160,255,245,0.35)'; g.lineWidth = 2;
      g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.stroke();
    } else if (t.type === 'vent') {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(t.x + 4, t.y + 6, t.r * 0.96, 0, TAU); g.fill();
      const d = g.createRadialGradient(t.x, t.y, 0, t.x, t.y, t.r);
      d.addColorStop(0, '#0c0a09'); d.addColorStop(0.8, '#24201d'); d.addColorStop(1, '#3a342f');
      g.fillStyle = d; g.beginPath(); g.arc(t.x, t.y, t.r * 0.94, 0, TAU); g.fill();
      g.strokeStyle = '#5b514a'; g.lineWidth = 7; g.beginPath(); g.arc(t.x, t.y, t.r * 0.94, 0, TAU); g.stroke();
      g.strokeStyle = '#17120f'; g.lineWidth = 3.5;
      for (let i = -4; i <= 4; i++) {
        const off = (i / 4.6) * t.r * 0.8;
        const hl = Math.sqrt(Math.max(0, (t.r * 0.82) ** 2 - off * off));
        g.beginPath(); g.moveTo(t.x - hl, t.y + off); g.lineTo(t.x + hl, t.y + off); g.stroke();
      }
      g.fillStyle = '#6b6058';
      for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU + 0.2; g.beginPath(); g.arc(t.x + cos(an) * t.r * 0.94, t.y + sin(an) * t.r * 0.94, 3.5, 0, TAU); g.fill(); }
    }
  }
}

/* ====================================================================== */
/* realm builders                                                         */
/* ====================================================================== */

/* ---------------- Dawnspire: the Observatory (moved verbatim from the old renderer) ---------------- */

function buildDawnspire(c) {
  const { g, a, W, H } = c;
  const rng = createRng(2024);
  c.rng = rng;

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

  // underside / depth + floor
  g.save(); g.translate(0, 26); c.trace(); g.fillStyle = '#0a0818'; g.fill(); g.restore();
  g.save(); c.trace(); g.shadowColor = 'rgba(255,200,110,0.45)'; g.shadowBlur = 46; g.fillStyle = '#241d3e'; g.fill(); g.restore();

  g.save();
  c.trace(); g.clip();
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

  drawTerrainBases(c);
  drawWards(c);

  // orrery rings engraved around the Relic
  const zr = a.relic.zoneRadius;
  g.strokeStyle = 'rgba(255,214,140,0.34)';
  for (const [r, lw] of [[zr + 70, 2], [zr + 150, 1.5], [zr + 270, 1]]) {
    g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
  }
  g.lineWidth = 2;
  for (let i = 0; i < 48; i++) {
    const an = (i / 48) * TAU;
    const r1 = zr + 70;
    const r2 = r1 + (i % 4 === 0 ? 26 : 12);
    g.beginPath(); g.moveTo(cos(an) * r1, sin(an) * r1); g.lineTo(cos(an) * r2, sin(an) * r2); g.stroke();
  }
  // orbiting planets (frozen in place: the orrery stopped at the Fracture)
  for (const [r, an, pr, col] of [[zr + 150, 0.6, 9, '#f2c14e'], [zr + 150, 3.4, 7, '#9b7dff'], [zr + 270, 1.9, 11, '#5fcf7a'], [zr + 270, 5.0, 8, '#59c8ff']]) {
    g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 14;
    g.beginPath(); g.arc(cos(an) * r, sin(an) * r, pr, 0, TAU); g.fill();
  }
  g.shadowBlur = 0;

  // First Fracture: glowing fault lines
  const fr = createRng(77);
  for (let k = 0; k < 7; k++) {
    let ang = (k / 7) * TAU + fr.range(-0.2, 0.2);
    let x = cos(ang) * 200; let y = sin(ang) * 200;
    const pts = [[x, y]];
    for (let s = 0; s < 14; s++) {
      ang += fr.range(-0.45, 0.45);
      x += cos(ang) * fr.range(50, 90); y += sin(ang) * fr.range(50, 90);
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
  c.trace(); g.lineWidth = 10; g.strokeStyle = '#6d5a3c'; g.stroke();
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
}

/* ---------------- Moonveil: the Silvermere Glade ---------------- */

function buildMoonveil(c) {
  const { g, a, th, W, H, hw, hh, rng } = c;
  voidBase(c, { nebula: ['90,110,230', '150,110,240', '60,160,220'], nebA: 0.15, stars: 420, starCol: '215,225,255' });

  // the huge pale moon, hanging over the north-east
  const mx = hw * 0.58; const my = -hh - 60; const mr = 175;
  glowRgb(g, mx, my, mr * 3.4, '170,190,255', 0.3);
  glowRgb(g, mx, my, mr * 1.8, '210,220,255', 0.28);
  const md = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
  md.addColorStop(0, '#fbfcff'); md.addColorStop(0.7, '#d5dcf6'); md.addColorStop(1, '#a9b6e6');
  g.fillStyle = md; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
  const mrng = createRng(404);
  for (let i = 0; i < 14; i++) {
    const an = mrng.range(0, TAU); const rr = mr * mrng.range(0.05, 0.85);
    g.fillStyle = `rgba(110,125,185,${mrng.range(0.08, 0.2)})`;
    g.beginPath(); g.arc(mx + cos(an) * rr, my + sin(an) * rr, mrng.range(10, 34), 0, TAU); g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 3;
  g.beginPath(); g.arc(mx, my, mr - 1.5, 0, TAU); g.stroke();
  // distant drifting cloud bands in the void
  for (let i = 0; i < 9; i++) {
    const x = rng.range(-W / 2, W / 2); const y = rng.range(-H / 2, H / 2);
    g.save(); g.translate(x, y); g.scale(3.4, 0.7);
    glowRgb(g, 0, 0, rng.range(60, 120), '120,140,220', 0.11);
    g.restore();
  }

  platformBegin(c, { under: '#050816', edge: '#1a2146', glow: 'rgba(160,180,255,0.4)', glowBlur: 50 });

  // wet moss + stone
  for (let i = 0; i < 1500; i++) {
    const tone = rng.pick(['60,120,150', '40,70,120', '110,130,190', '20,30,70']);
    g.fillStyle = `rgba(${tone},${rng.range(0.05, 0.16)})`;
    g.beginPath(); g.ellipse(rng.range(-hw, hw), rng.range(-hh, hh), rng.range(3, 16), rng.range(2, 8), rng.range(0, PI), 0, TAU); g.fill();
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(150,165,225,${rng.range(0.03, 0.07)})`;
    blobPath(g, rng.range(-hw, hw), rng.range(-hh, hh), rng.range(40, 110), rng, 10, 0.35); g.fill();
  }
  // ferns / grass tufts
  g.lineCap = 'round';
  for (let i = 0; i < 500; i++) {
    const x = rng.range(-hw, hw); const y = rng.range(-hh, hh);
    g.strokeStyle = `rgba(${rng.pick(['110,170,200', '90,130,210', '150,200,230'])},${rng.range(0.15, 0.35)})`; g.lineWidth = 1.4;
    for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + k * 5, y - rng.range(6, 13)); g.stroke(); }
  }
  // moonlight spilling from the sky onto the glade
  const ml = g.createRadialGradient(0, 0, 40, 0, 0, 720);
  ml.addColorStop(0, 'rgba(190,205,255,0.24)'); ml.addColorStop(0.5, 'rgba(150,170,240,0.09)'); ml.addColorStop(1, 'rgba(150,170,240,0)');
  g.fillStyle = ml; g.fillRect(-hw, -hh, hw * 2, hh * 2);

  // silver pools reflecting the moon
  for (let i = 0; i < 6; i++) {
    const rx = rng.range(62, 118); const ry = rx * rng.range(0.5, 0.7);
    const p = freeSpot(c, rx, 60);
    if (!p) continue;
    g.save(); g.translate(p.x, p.y); g.rotate(rng.range(-0.3, 0.3));
    g.fillStyle = 'rgba(8,12,40,0.5)'; g.beginPath(); g.ellipse(3, 5, rx + 8, ry + 8, 0, 0, TAU); g.fill();
    const pg = g.createRadialGradient(-rx * 0.2, -ry * 0.3, 4, 0, 0, rx);
    pg.addColorStop(0, '#dfe7ff'); pg.addColorStop(0.45, '#8da0dc'); pg.addColorStop(1, '#3d4a8c');
    g.fillStyle = pg; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(210,222,255,0.6)'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(-rx * 0.25, -ry * 0.25, rx * 0.22, ry * 0.16, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.5;
    for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(rx * 0.1, ry * (0.1 + k * 0.2), rx * (0.5 - k * 0.1), ry * 0.04, 0, 0, TAU); g.stroke(); }
    g.restore();
  }

  drawTerrainBases(c);
  drawWards(c, { tick: 'dot', ticks: 12 });

  // moon-phase ring engraved around the Relic
  const zr = a.relic.zoneRadius;
  g.strokeStyle = 'rgba(200,214,255,0.4)';
  for (const [r, lw] of [[zr + 60, 2], [zr + 118, 1.5], [zr + 250, 1]]) { g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
  for (let i = 0; i < 8; i++) {
    const an = (i / 8) * TAU - PI / 2; const px = cos(an) * (zr + 90); const py = sin(an) * (zr + 90); const pr = 15;
    g.save(); g.beginPath(); g.arc(px, py, pr, 0, TAU); g.clip();
    g.fillStyle = 'rgba(225,232,255,0.85)'; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    g.fillStyle = '#232b52'; g.beginPath(); g.arc(px + (i / 8) * pr * 2.4 - pr * 0.2, py, pr, 0, TAU); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(200,214,255,0.7)'; g.lineWidth = 1.5; g.beginPath(); g.arc(px, py, pr, 0, TAU); g.stroke();
  }
  g.strokeStyle = 'rgba(200,214,255,0.34)'; g.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const an = (i / 40) * TAU; const r1 = zr + 118; const r2 = r1 + (i % 5 === 0 ? 24 : 10);
    g.beginPath(); g.moveTo(cos(an) * r1, sin(an) * r1); g.lineTo(cos(an) * r2, sin(an) * r2); g.stroke();
  }
  // rune ring
  g.fillStyle = 'rgba(185,162,255,0.5)';
  for (let i = 0; i < 16; i++) {
    const an = (i / 16) * TAU + 0.1; const r1 = zr + 250 - 20;
    g.save(); g.translate(cos(an) * r1, sin(an) * r1); g.rotate(an + PI / 2);
    g.fillRect(-1.2, -9, 2.4, 18); g.fillRect(-6, -2 - (i % 3) * 3, 12, 2); g.fillRect(-1.2 + (i % 2) * 4, 2, 6, 2);
    g.restore();
  }
  g.restore();

  // --- rim: mossy stone lip with reeds and pebbles ---
  rimStroke(c, 12, 3, '#33406e', '#b9c8ff');
  perimeterDecor(c, 210, (p, i) => {
    const o = rng.range(-4, 26);
    const x = p.x + p.nx * o; const y = p.y + p.ny * o;
    if (i % 3 === 0) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(x + 3, y + 4, 10, 8, 0, 0, TAU); g.fill();
      g.fillStyle = rng.pick(['#4b5890', '#59669f', '#3a4478']); blobPath(g, x, y, rng.range(7, 14), rng, 7, 0.3); g.fill();
    } else {
      g.strokeStyle = rng.pick(['#4f8f96', '#6aa7b0', '#3f6f92']); g.lineWidth = 1.8;
      for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + k * 5, y + p.ny * 10, x + k * 9 + p.nx * 4, y + p.ny * 20 - 4); g.stroke(); }
    }
  });
}

/* ---------------- Verdant: the Heartwood Grove ---------------- */

function drawRoot(g, x, y, ang, len, w, cols, rng) {
  const segs = Math.max(6, Math.round(len / 36));
  const path = [[x, y]];
  let px = x; let py = y; let a = ang;
  for (let i = 0; i < segs; i++) {
    a += rng.range(-0.32, 0.32);
    const l = len / segs;
    px += cos(a) * l; py += sin(a) * l; path.push([px, py]);
  }
  g.lineCap = 'round';
  for (const [col, k, off] of [['rgba(0,0,0,0.35)', 1.35, 5], [cols[0], 1.15, 2], [cols[1], 0.85, 0], [cols[2], 0.25, -2]]) {
    for (let i = 0; i < segs; i++) {
      g.lineWidth = Math.max(1.2, w * (1 - (i / segs) * 0.78) * k);
      g.strokeStyle = col;
      g.beginPath(); g.moveTo(path[i][0] + off, path[i][1] + off); g.lineTo(path[i + 1][0] + off, path[i + 1][1] + off); g.stroke();
    }
  }
}

function buildVerdant(c) {
  const { g, a, hw, hh, W, H, rng } = c;
  voidBase(c, { nebula: ['40,120,60', '30,90,70', '90,140,50'], nebA: 0.13, stars: 150, starCol: '190,255,190', starMax: 0.45 });
  // distant canopy silhouettes and light rays
  for (let i = 0; i < 46; i++) {
    g.fillStyle = `rgba(1,10,4,${rng.range(0.35, 0.7)})`;
    blobPath(g, rng.range(-W / 2, W / 2), rng.range(-H / 2, H / 2), rng.range(60, 150), rng, 12, 0.35); g.fill();
  }
  for (let i = 0; i < 6; i++) {
    const x = rng.range(-W / 2, W / 2);
    const gr = g.createLinearGradient(x, -H / 2, x + 400, H / 2);
    gr.addColorStop(0, 'rgba(190,255,170,0.07)'); gr.addColorStop(1, 'rgba(190,255,170,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, -H / 2); g.lineTo(x + 90, -H / 2); g.lineTo(x + 520, H / 2); g.lineTo(x + 330, H / 2); g.closePath(); g.fill();
  }

  platformBegin(c, { under: '#030a05', edge: '#16271a', glow: 'rgba(140,242,160,0.3)', glowBlur: 40 });

  // moss carpet
  for (let i = 0; i < 2600; i++) {
    const tone = rng.pick(['40,90,40', '70,120,50', '20,60,35', '100,140,60', '30,50,28']);
    g.fillStyle = `rgba(${tone},${rng.range(0.07, 0.2)})`;
    g.beginPath(); g.ellipse(rng.range(-hw, hw), rng.range(-hh, hh), rng.range(4, 20), rng.range(3, 10), rng.range(0, PI), 0, TAU); g.fill();
  }
  for (let i = 0; i < 30; i++) { // dirt patches
    g.fillStyle = `rgba(70,50,28,${rng.range(0.08, 0.18)})`;
    blobPath(g, rng.range(-hw, hw), rng.range(-hh, hh), rng.range(30, 80), rng, 10, 0.4); g.fill();
  }
  // ruined stone half-swallowed by vines
  for (let i = 0; i < 7; i++) {
    const p = freeSpot(c, 60, 50, 0.95);
    if (!p) continue;
    g.save(); g.translate(p.x, p.y); g.rotate(rng.range(-0.6, 0.6));
    for (let k = 0; k < rng.int(2, 3); k++) {
      const bw = rng.range(40, 78); const bh = rng.range(20, 34); const ox = k * rng.range(30, 52) - 40; const oy = rng.range(-14, 14);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(ox + 4, oy + 6, bw, bh);
      g.fillStyle = rng.pick(['#5d6a58', '#4f5d4c', '#6a7562']); g.fillRect(ox, oy, bw, bh);
      g.fillStyle = 'rgba(120,170,70,0.5)'; g.fillRect(ox, oy, bw, bh * 0.35);
      g.strokeStyle = 'rgba(15,25,12,0.6)'; g.lineWidth = 1.5; g.strokeRect(ox, oy, bw, bh);
    }
    g.strokeStyle = 'rgba(40,110,45,0.8)'; g.lineWidth = 2.5;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(rng.range(-40, 40), rng.range(-10, 20)); g.bezierCurveTo(rng.range(-40, 40), rng.range(-30, 30), rng.range(-40, 40), rng.range(-30, 30), rng.range(-50, 50), rng.range(-20, 30)); g.stroke(); }
    g.restore();
  }

  // the stump of the great tree that stood where the Relic floats now
  const zr = a.relic.zoneRadius;
  const stump = g.createRadialGradient(0, 0, 10, 0, 0, zr + 50);
  stump.addColorStop(0, 'rgba(70,48,24,0.62)'); stump.addColorStop(0.85, 'rgba(60,44,22,0.4)'); stump.addColorStop(1, 'rgba(60,44,22,0)');
  g.fillStyle = stump; g.beginPath(); g.arc(0, 0, zr + 50, 0, TAU); g.fill();
  for (let r = 36; r < zr + 20; r += 17) {
    g.strokeStyle = (r / 17) % 2 < 1 ? 'rgba(25,15,6,0.5)' : 'rgba(150,115,65,0.3)'; g.lineWidth = 2.2;
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
  }
  g.strokeStyle = 'rgba(25,15,6,0.45)'; g.lineWidth = 2.5;
  for (let i = 0; i < 7; i++) { const an = rng.range(0, TAU); g.beginPath(); g.moveTo(cos(an) * 20, sin(an) * 20); g.lineTo(cos(an) * (zr + 6), sin(an) * (zr + 6)); g.stroke(); }

  // glowing leaf ring
  g.fillStyle = 'rgba(140,242,160,0.4)';
  for (let i = 0; i < 24; i++) {
    const an = (i / 24) * TAU; g.save(); g.translate(cos(an) * (zr + 62), sin(an) * (zr + 62)); g.rotate(an);
    g.beginPath(); g.ellipse(0, 0, 15, 5, 0, 0, TAU); g.fill(); g.restore();
  }
  g.strokeStyle = 'rgba(140,242,160,0.4)'; g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, zr + 62, 0, TAU); g.stroke();

  drawTerrainBases(c);
  drawWards(c, { tick: 'diamond', ticks: 10 });

  // giant roots network
  const cols = ['#3b2a16', '#6e4c28', '#b88a52'];
  for (let i = 0; i < 9; i++) { // from the stump outward
    const an = (i / 9) * TAU + rng.range(-0.2, 0.2);
    drawRoot(g, cos(an) * (zr + 36), sin(an) * (zr + 36), an + rng.range(-0.2, 0.2), rng.range(190, 330), rng.range(11, 17), cols, rng);
  }
  for (let i = 0; i < 20; i++) { // from the rim inward
    const p = c.perim(i / 20 + rng.range(-0.02, 0.02));
    drawRoot(g, p.x + p.nx * 20, p.y + p.ny * 20, Math.atan2(-p.ny, -p.nx) + rng.range(-0.5, 0.5), rng.range(180, 420), rng.range(16, 30), cols, rng);
  }
  // moss over roots + flowers
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${rng.pick(['90,150,60', '60,120,50'])},${rng.range(0.15, 0.3)})`;
    g.beginPath(); g.ellipse(rng.range(-hw, hw), rng.range(-hh, hh), rng.range(3, 9), rng.range(2, 5), rng.range(0, PI), 0, TAU); g.fill();
  }
  g.lineCap = 'round';
  for (let i = 0; i < 700; i++) {
    const x = rng.range(-hw, hw); const y = rng.range(-hh, hh);
    g.strokeStyle = `rgba(${rng.pick(['120,200,80', '170,230,110', '80,160,70'])},${rng.range(0.25, 0.5)})`; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + rng.range(-3, 3), y - rng.range(5, 11)); g.stroke();
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = rng.pick(['rgba(255,190,220,0.8)', 'rgba(255,245,200,0.8)', 'rgba(210,180,255,0.7)']);
    g.beginPath(); g.arc(rng.range(-hw, hw), rng.range(-hh, hh), rng.range(1.5, 3), 0, TAU); g.fill();
  }
  g.restore();

  // rim: knotted bark wall with moss
  rimStroke(c, 16, 4, '#352512', '#a9d86b');
  perimeterDecor(c, 260, (p) => {
    const o = rng.range(-6, 30);
    g.fillStyle = `rgba(${rng.pick(['70,130,50', '100,160,60', '40,100,50'])},${rng.range(0.55, 0.9)})`;
    g.beginPath(); g.arc(p.x + p.nx * o, p.y + p.ny * o, rng.range(4, 13), 0, TAU); g.fill();
  });
  perimeterDecor(c, 36, (p) => {
    drawRoot(g, p.x + p.nx * 8, p.y + p.ny * 8, Math.atan2(p.ny, p.nx) + rng.range(-0.7, 0.7), rng.range(60, 140), rng.range(8, 14), cols, rng);
  });
}


/* ---------------- Cinderfall: the Emberforge Causeway ---------------- */

function buildCinderfall(c) {
  const { g, a, hw, hh, W, H, rng } = c;
  voidBase(c, { nebula: ['200,60,20', '120,30,20', '255,120,40'], nebA: 0.17, stars: 160, starCol: '255,150,80', starMax: 0.5 });
  // smoke banks and rivers of slow fire beneath the causeway
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(8,2,2,${rng.range(0.25, 0.55)})`;
    blobPath(g, rng.range(-W / 2, W / 2), rng.range(-H / 2, H / 2), rng.range(70, 170), rng, 12, 0.35); g.fill();
  }
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const horiz = i % 2 === 0;
    const off = (rng.range(0.15, 1) * (horiz ? hh + margin(c) : hw + margin(c))) * (rng.chance(0.5) ? -1 : 1);
    const pts = [];
    for (let k = 0; k <= 16; k++) {
      const u = (k / 16 - 0.5) * (horiz ? W : H);
      const w = sin(k * 0.9 + i) * 36 + rng.range(-10, 10);
      pts.push(horiz ? [u, off + w] : [off + w, u]);
    }
    for (const [lw, col] of [[26, 'rgba(255,90,20,0.10)'], [11, 'rgba(255,120,30,0.28)'], [3.5, 'rgba(255,200,90,0.7)']]) {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
      pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    }
  }

  platformBegin(c, { under: '#070202', edge: '#2a1410', glow: 'rgba(255,110,40,0.55)', glowBlur: 60 });

  // basalt hex plates
  const s = 62; const w = Math.sqrt(3) * s; const rowH = 1.5 * s;
  for (let row = -Math.ceil(hh / rowH) - 1; row <= Math.ceil(hh / rowH) + 1; row++) {
    const y = row * rowH; const off = (row & 1) ? w / 2 : 0;
    for (let x = -hw - w + off; x <= hw + w; x += w) {
      const v = rng.range(-9, 16);
      g.fillStyle = rgb(44 + v, 35 + v * 0.8, 33 + v * 0.7);
      hexPath(g, x, y, s - 2.5); g.fill();
      g.strokeStyle = 'rgba(8,3,2,0.7)'; g.lineWidth = 2.2; g.stroke();
      if (rng.chance(0.35)) { g.fillStyle = `rgba(255,255,255,${rng.range(0.02, 0.05)})`; hexPath(g, x - 3, y - 4, s * 0.55); g.fill(); }
      if (rng.chance(0.12)) { g.fillStyle = 'rgba(255,110,40,0.06)'; hexPath(g, x, y, s - 3); g.fill(); }
    }
  }
  for (let i = 0; i < 700; i++) { // soot + scuffs
    g.fillStyle = `rgba(${rng.pick(['0,0,0', '120,60,30'])},${rng.range(0.03, 0.09)})`;
    g.fillRect(rng.range(-hw, hw), rng.range(-hh, hh), rng.range(2, 12), rng.range(2, 6));
  }
  // glowing cracks
  const crack = (x, y, ang, segs, len) => {
    const pts = [[x, y]];
    for (let k = 0; k < segs; k++) { ang += rng.range(-0.7, 0.7); x += cos(ang) * rng.range(len * 0.5, len); y += sin(ang) * rng.range(len * 0.5, len); pts.push([x, y]); }
    for (const [lw, col] of [[9, 'rgba(255,90,20,0.10)'], [4, 'rgba(255,120,30,0.26)'], [1.6, 'rgba(255,190,90,0.85)']]) {
      g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round';
      g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
    }
  };
  for (let i = 0; i < 26; i++) crack(rng.range(-hw, hw), rng.range(-hh, hh), rng.range(0, TAU), rng.int(4, 9), 55);
  for (const t of a.terrain || []) {
    if (t.type !== 'lava') continue;
    for (let i = 0; i < 7; i++) { const an = (i / 7) * TAU + rng.range(-0.3, 0.3); crack(t.x + cos(an) * (t.r + 16), t.y + sin(an) * (t.r + 16), an, rng.int(3, 6), 48); }
  }
  // heat haze over the whole floor
  const hz = g.createRadialGradient(0, 0, 80, 0, 0, 800);
  hz.addColorStop(0, 'rgba(255,110,40,0.16)'); hz.addColorStop(1, 'rgba(255,110,40,0)');
  g.fillStyle = hz; g.fillRect(-hw, -hh, hw * 2, hh * 2);

  drawTerrainBases(c);

  // slag-glass dais under the Relic
  const zr = a.relic.zoneRadius;
  const dais = g.createRadialGradient(0, 0, 10, 0, 0, zr + 60);
  dais.addColorStop(0, '#3d1a0e'); dais.addColorStop(0.6, '#1a0b08'); dais.addColorStop(1, '#0a0403');
  g.fillStyle = dais; g.beginPath(); g.arc(0, 0, zr + 60, 0, TAU); g.fill();
  for (const [r, lw, col] of [[zr + 60, 6, 'rgba(255,120,40,0.7)'], [zr + 36, 2, 'rgba(255,200,120,0.4)'], [zr * 0.55, 2, 'rgba(255,150,60,0.4)']]) {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke();
  }
  for (let i = 0; i < 12; i++) {
    const an = (i / 12) * TAU; g.strokeStyle = 'rgba(255,140,50,0.55)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cos(an) * zr * 0.55, sin(an) * zr * 0.55); g.lineTo(cos(an) * (zr + 36), sin(an) * (zr + 36)); g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 5;
  g.beginPath(); g.arc(0, 0, zr + 20, 3.6, 4.6); g.stroke();

  drawWards(c, { tick: 'diamond', ticks: 10 });
  g.restore();

  // rim: scorched edge + obsidian shards
  rimStroke(c, 12, 3, '#4a1d0f', '#ff8a4c');
  perimeterDecor(c, 90, (p) => {
    const o = rng.range(2, 24); const x = p.x + p.nx * o; const y = p.y + p.ny * o;
    const hgt = rng.range(12, 30); const wd = rng.range(5, 10);
    const tx = p.nx * hgt * 0.5; const ty = p.ny * hgt * 0.5 - hgt;
    g.fillStyle = 'rgba(255,90,20,0.25)'; g.beginPath(); g.arc(x, y, wd * 1.7, 0, TAU); g.fill();
    g.fillStyle = '#0d0a0c'; g.beginPath(); g.moveTo(x - wd, y); g.lineTo(x + tx, y + ty); g.lineTo(x + wd, y); g.closePath(); g.fill();
    g.fillStyle = '#3a3340'; g.beginPath(); g.moveTo(x - wd * 0.2, y); g.lineTo(x + tx, y + ty); g.lineTo(x + wd, y); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,130,50,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - wd, y); g.lineTo(x + wd, y); g.stroke();
  });
}

function margin(c) { return c.margin || 260; }

/* ---------------- Stormcrown: the Thunderspire Crown ---------------- */

function buildStormcrown(c) {
  const { g, a, hw, hh, W, H, rng } = c;
  voidBase(c, { nebula: ['40,80,160', '70,60,150', '30,120,170'], nebA: 0.16, stars: 40, starCol: '190,220,255', starMax: 0.4 });
  // cloud sea
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 34; i++) {
      const x = rng.range(-W / 2, W / 2); const y = rng.range(-H / 2, H / 2); const r = rng.range(90, 220);
      const tone = ['20,32,60', '50,70,110', '90,115,160'][layer];
      g.save(); g.translate(x, y); g.scale(1.6, 0.8);
      glowRgb(g, 0, 0, r, tone, 0.2 + layer * 0.04);
      g.restore();
    }
  }
  // distant lightning
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = 0; k < 5; k++) {
    const side = k % 2 ? 1 : -1;
    const x0 = side * rng.range(hw * 0.7, hw + 200); const y0 = -H / 2;
    let x = x0; let y = y0;
    const pts = [[x, y]];
    while (y < rng.range(-hh * 0.2, hh * 0.7)) { x += rng.range(-34, 34); y += rng.range(30, 60); pts.push([x, y]); }
    for (const [lw, col] of [[14, 'rgba(120,190,255,0.10)'], [5, 'rgba(160,220,255,0.28)'], [1.6, 'rgba(235,248,255,0.8)']]) {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
    }
  }

  platformBegin(c, { under: '#02050e', edge: '#1a2840', glow: 'rgba(120,210,255,0.5)', glowBlur: 52 });

  // storm-glass tiles
  const ts = 94;
  for (let ty = -hh - ts; ty < hh + ts; ty += ts) {
    for (let tx = -hw - ts; tx < hw + ts; tx += ts) {
      const v = rng.range(-9, 12);
      g.fillStyle = rgb(44 + v, 62 + v, 92 + v * 1.1);
      g.fillRect(tx + 2, ty + 2, ts - 4, ts - 4);
      const gr = g.createLinearGradient(tx, ty, tx + ts, ty + ts);
      gr.addColorStop(0, 'rgba(190,230,255,0.13)'); gr.addColorStop(0.5, 'rgba(190,230,255,0)'); gr.addColorStop(1, 'rgba(0,10,30,0.22)');
      g.fillStyle = gr; g.fillRect(tx + 2, ty + 2, ts - 4, ts - 4);
      g.strokeStyle = 'rgba(200,236,255,0.22)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(tx + 2, ty + ts - 2); g.lineTo(tx + 2, ty + 2); g.lineTo(tx + ts - 2, ty + 2); g.stroke();
      g.strokeStyle = 'rgba(0,8,24,0.5)';
      g.beginPath(); g.moveTo(tx + ts - 2, ty + 2); g.lineTo(tx + ts - 2, ty + ts - 2); g.lineTo(tx + 2, ty + ts - 2); g.stroke();
      if (rng.chance(0.08)) { g.fillStyle = 'rgba(160,230,255,0.12)'; g.fillRect(tx + 8, ty + 8, ts - 16, ts - 16); }
      if (rng.chance(0.06)) { // hairline fracture
        g.strokeStyle = 'rgba(210,240,255,0.25)'; g.lineWidth = 1; g.beginPath();
        jagged(g, tx + rng.range(6, ts - 6), ty + 4, tx + rng.range(6, ts - 6), ty + ts - 4, rng, 6, 18); g.stroke();
      }
    }
  }
  // diagonal sheen across the glass
  for (let i = 0; i < 7; i++) {
    const x = rng.range(-hw, hw);
    g.fillStyle = `rgba(190,230,255,${rng.range(0.025, 0.05)})`;
    g.beginPath(); g.moveTo(x, -hh); g.lineTo(x + rng.range(30, 90), -hh); g.lineTo(x + 400, hh); g.lineTo(x + 340, hh); g.closePath(); g.fill();
  }

  // conduit lines to the Relic
  const zr = a.relic.zoneRadius;
  const conduit = (pts) => {
    for (const [lw, col] of [[12, 'rgba(70,190,255,0.08)'], [5, 'rgba(90,210,255,0.22)'], [1.8, 'rgba(180,240,255,0.85)']]) {
      g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
    }
    g.fillStyle = '#c8f2ff';
    for (const [x, y] of pts.slice(1)) { g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fill(); }
  };
  for (const w of a.wards) conduit([[Math.sign(w.x) * zr, 0], [w.x - Math.sign(w.x) * w.radius, 0]]);
  for (const o of a.obstacles) {
    const dx = o.x; const dy = o.y; const m = Math.min(Math.abs(dx), Math.abs(dy));
    const sx = Math.sign(dx) || 1;
    const start = [sx * zr, 0];
    const bend = [dx - sx * m, 0];
    if (Math.abs(dx) < 1) { conduit([[0, Math.sign(dy) * zr], [0, dy]]); continue; }
    conduit(Math.abs(bend[0]) > zr ? [start, bend, [dx, dy]] : [[sx * zr, 0], [dx, dy]]);
  }
  // spire footing rings
  for (const o of a.obstacles) {
    g.strokeStyle = 'rgba(140,225,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(o.x, o.y, o.r + 16, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(140,225,255,0.25)'; g.lineWidth = 1; g.beginPath(); g.arc(o.x, o.y, o.r + 26, 0, TAU); g.stroke();
  }
  drawTerrainBases(c);

  // compass dais around the Relic
  const dz = g.createRadialGradient(0, 0, 10, 0, 0, zr + 90);
  dz.addColorStop(0, 'rgba(120,220,255,0.30)'); dz.addColorStop(1, 'rgba(120,220,255,0)');
  g.fillStyle = dz; g.beginPath(); g.arc(0, 0, zr + 90, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(170,236,255,0.6)'; g.lineWidth = 2.5;
  hexPath(g, 0, 0, zr + 58, 0); g.stroke();
  hexPath(g, 0, 0, zr + 118, 0); g.lineWidth = 1.5; g.stroke();
  for (let i = 0; i < 6; i++) {
    const an = (i / 6) * TAU; g.beginPath(); g.moveTo(cos(an) * (zr + 58), sin(an) * (zr + 58)); g.lineTo(cos(an) * (zr + 118), sin(an) * (zr + 118)); g.stroke();
    g.fillStyle = '#c8f2ff'; g.beginPath(); g.arc(cos(an) * (zr + 118), sin(an) * (zr + 118), 4.5, 0, TAU); g.fill();
  }
  drawWards(c, { tick: 'line', ticks: 12 });
  g.restore();

  // rim: bevelled metal with braces and lamps
  rimStroke(c, 14, 3.5, '#2d435f', '#8fdcff');
  perimeterDecor(c, 70, (p, i) => {
    const x = p.x + p.nx * 14; const y = p.y + p.ny * 14;
    g.fillStyle = '#1d2c42'; g.save(); g.translate(x, y); g.rotate(Math.atan2(p.ny, p.nx)); g.fillRect(-4, -9, 12, 18); g.restore();
    if (i % 2 === 0) { g.fillStyle = 'rgba(120,225,255,0.3)'; g.beginPath(); g.arc(x + p.nx * 6, y + p.ny * 6, 9, 0, TAU); g.fill(); g.fillStyle = '#d8f6ff'; g.beginPath(); g.arc(x + p.nx * 6, y + p.ny * 6, 3, 0, TAU); g.fill(); }
  });
}

/* ---------------- Stillwater: the Hymn Reef ---------------- */

function drawCoralCluster(g, x, y, s, rng, palette) {
  g.lineCap = 'round';
  const n = rng.int(5, 9);
  for (let i = 0; i < n; i++) {
    const col = rng.pick(palette);
    let px = x + rng.range(-s * 0.4, s * 0.4); let py = y + rng.range(-s * 0.2, s * 0.2);
    let an = -PI / 2 + rng.range(-0.8, 0.8);
    const segs = rng.int(3, 5); const w0 = rng.range(3, 6);
    for (let k = 0; k < segs; k++) {
      const nx = px + cos(an) * s * 0.25; const ny = py + sin(an) * s * 0.25;
      g.strokeStyle = 'rgba(0,20,30,0.35)'; g.lineWidth = w0 * (1 - k / segs) + 2; g.beginPath(); g.moveTo(px + 2, py + 3); g.lineTo(nx + 2, ny + 3); g.stroke();
      g.strokeStyle = col; g.lineWidth = w0 * (1 - k / segs) + 1; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
      px = nx; py = ny; an += rng.range(-0.6, 0.6);
    }
    g.fillStyle = '#fff3f0'; g.beginPath(); g.arc(px, py, 2.2, 0, TAU); g.fill();
  }
}

function buildStillwater(c) {
  const { g, a, hw, hh, W, H, rng } = c;
  voidBase(c, { nebula: ['20,120,160', '10,80,140', '40,170,180'], nebA: 0.17, stars: 90, starCol: '170,255,245', starMax: 0.4 });
  for (let i = 0; i < 20; i++) { // far kelp
    const x = rng.range(-W / 2, W / 2); const y = H / 2;
    g.strokeStyle = `rgba(2,30,40,${rng.range(0.4, 0.7)})`; g.lineWidth = rng.range(6, 14); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + rng.range(-60, 60), y - 160, x + rng.range(-60, 60), y - 280, x + rng.range(-70, 70), y - rng.range(300, 520)); g.stroke();
  }
  for (let i = 0; i < 6; i++) { // surface light from above
    const x = rng.range(-W / 2, W / 2);
    const gr = g.createLinearGradient(x, -H / 2, x + 300, H / 2);
    gr.addColorStop(0, 'rgba(160,255,240,0.09)'); gr.addColorStop(1, 'rgba(160,255,240,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, -H / 2); g.lineTo(x + 140, -H / 2); g.lineTo(x + 520, H / 2); g.lineTo(x + 200, H / 2); g.closePath(); g.fill();
  }

  platformBegin(c, { under: '#010a12', edge: '#0f3a4a', glow: 'rgba(120,255,235,0.45)', glowBlur: 50 });

  // sand ripples
  g.lineWidth = 1.6;
  for (let i = 0; i < 90; i++) {
    const y = rng.range(-hh, hh); const x0 = rng.range(-hw, hw * 0.6); const len = rng.range(160, 460); const ph = rng.range(0, TAU);
    g.strokeStyle = rng.chance(0.5) ? 'rgba(255,240,200,0.07)' : 'rgba(0,40,55,0.15)';
    g.beginPath();
    for (let k = 0; k <= 12; k++) { const x = x0 + (len * k) / 12; const yy = y + sin(k * 0.9 + ph) * 5; if (k) g.lineTo(x, yy); else g.moveTo(x, yy); }
    g.stroke();
  }
  for (let i = 0; i < 1100; i++) {
    g.fillStyle = `rgba(${rng.pick(['255,235,190', '20,70,80', '90,200,200'])},${rng.range(0.04, 0.1)})`;
    g.beginPath(); g.arc(rng.range(-hw, hw), rng.range(-hh, hh), rng.range(1, 5), 0, TAU); g.fill();
  }
  // caustic network
  g.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const x = rng.range(-hw, hw); const y = rng.range(-hh, hh);
    if (sin(x * 0.011) * sin(y * 0.014 + 1) < -0.1) continue;
    const l = rng.range(24, 60); const an = rng.range(0, TAU);
    g.strokeStyle = `rgba(210,255,245,${rng.range(0.06, 0.16)})`; g.lineWidth = rng.range(1.2, 3);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + cos(an + 1) * l, y + sin(an + 1) * l, x + cos(an) * l, y + sin(an) * l); g.stroke();
  }

  // sunken amphitheatre steps around the Relic
  const zr = a.relic.zoneRadius;
  for (let k = 5; k >= 0; k--) {
    const r = zr + 24 + k * 46;
    g.fillStyle = k % 2 ? 'rgba(10,70,85,0.28)' : 'rgba(20,110,120,0.26)';
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(180,255,245,0.32)'; g.lineWidth = 2.5; g.stroke();
    g.strokeStyle = 'rgba(0,30,40,0.35)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r + 3, 0, TAU); g.stroke();
  }
  glowRgb(g, 0, 0, 300, '190,255,245', 0.34);
  for (let i = 0; i < 24; i++) { // radial aisles
    const an = (i / 24) * TAU; g.strokeStyle = 'rgba(0,40,50,0.3)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cos(an) * (zr + 24), sin(an) * (zr + 24)); g.lineTo(cos(an) * (zr + 270), sin(an) * (zr + 270)); g.stroke();
  }

  // coral beds, seaweed, shells
  const pal = ['#ff7fae', '#ff9fc8', '#c78bff', '#9b7dff', '#ffb27a'];
  for (let i = 0; i < 14; i++) {
    const p = freeSpot(c, 50, 40, 0.95);
    if (p) drawCoralCluster(g, p.x, p.y, rng.range(34, 56), rng, pal);
  }
  for (let i = 0; i < 40; i++) {
    const p = freeSpot(c, 20, 20, 0.95); if (!p) continue;
    g.strokeStyle = `rgba(${rng.pick(['30,140,110', '50,170,120'])},0.6)`; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(p.x, p.y); g.bezierCurveTo(p.x - 10, p.y - 14, p.x + 10, p.y - 26, p.x + rng.range(-6, 6), p.y - rng.range(34, 52)); g.stroke();
  }
  drawTerrainBases(c);
  drawWards(c, { tick: 'dot', ticks: 12 });

  // light shafts
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const x = -hw + (i + 0.4) * ((hw * 2) / 5.5);
    const gr = g.createLinearGradient(x, -hh, x + 260, hh);
    gr.addColorStop(0, 'rgba(170,255,240,0.14)'); gr.addColorStop(1, 'rgba(170,255,240,0.01)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, -hh); g.lineTo(x + 100, -hh); g.lineTo(x + 480, hh); g.lineTo(x + 260, hh); g.closePath(); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  g.restore();

  // rim: glassy lip, pearls and coral
  rimStroke(c, 12, 3, '#14606e', '#a5fff2');
  perimeterDecor(c, 36, (p) => drawCoralCluster(g, p.x + p.nx * 14, p.y + p.ny * 14, rng.range(26, 44), rng, pal));
  perimeterDecor(c, 120, (p) => {
    const o = rng.range(0, 26);
    g.strokeStyle = 'rgba(200,255,250,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(p.x + p.nx * o, p.y + p.ny * o, rng.range(2, 6), 0, TAU); g.stroke();
  });
}

/* ---------------- Ironhold: the Hearthforge Foundry ---------------- */

function drawChain(g, x1, y1, x2, y2, sag, links, col) {
  g.strokeStyle = col; g.lineWidth = 3;
  let px = x1; let py = y1;
  for (let i = 1; i <= links; i++) {
    const u = i / links; const x = x1 + (x2 - x1) * u; const y = y1 + (y2 - y1) * u + sag * 4 * u * (1 - u);
    const an = Math.atan2(y - py, x - px);
    g.save(); g.translate((x + px) / 2, (y + py) / 2); g.rotate(an);
    g.beginPath(); g.ellipse(0, 0, 8, i % 2 ? 4.5 : 2.6, 0, 0, TAU); g.stroke(); g.restore();
    px = x; py = y;
  }
}

function buildIronhold(c) {
  const { g, a, hw, hh, W, H, rng } = c;
  voidBase(c, { nebula: ['160,70,20', '90,40,20'], nebA: 0.14, count: 4, stars: 60, starCol: '255,160,90', starMax: 0.35 });
  for (let i = 0; i < 10; i++) { // far pillars of the deep forge
    const x = rng.range(-W / 2, W / 2);
    g.fillStyle = `rgba(0,0,0,${rng.range(0.3, 0.6)})`; g.fillRect(x, -H / 2, rng.range(30, 80), H);
  }
  const fg = g.createLinearGradient(0, H / 2, 0, 0);
  fg.addColorStop(0, 'rgba(255,110,30,0.22)'); fg.addColorStop(1, 'rgba(255,110,30,0)');
  g.fillStyle = fg; g.fillRect(-W / 2, 0, W, H / 2);

  // outer wall band
  const wt = 74;
  g.fillStyle = '#0b0807'; g.fillRect(-hw - wt - 6, -hh - wt - 6 + 14, (hw + wt + 6) * 2, (hh + wt + 6) * 2);
  g.fillStyle = '#25201d'; g.fillRect(-hw - wt, -hh - wt, (hw + wt) * 2, (hh + wt) * 2);
  g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 3;
  for (let x = -hw - wt; x <= hw + wt; x += 128) { g.beginPath(); g.moveTo(x, -hh - wt); g.lineTo(x, -hh); g.moveTo(x, hh); g.lineTo(x, hh + wt); g.stroke(); }
  for (let y = -hh - wt; y <= hh + wt; y += 128) { g.beginPath(); g.moveTo(-hw - wt, y); g.lineTo(-hw, y); g.moveTo(hw, y); g.lineTo(hw + wt, y); g.stroke(); }
  g.fillStyle = '#4a423c';
  for (let x = -hw - wt + 20; x < hw + wt; x += 64) for (const yy of [-hh - wt + 14, -hh - 14, hh + 14, hh + wt - 14]) { g.beginPath(); g.arc(x, yy, 3.5, 0, TAU); g.fill(); }
  for (let y = -hh - wt + 20; y < hh + wt; y += 64) for (const xx of [-hw - wt + 14, -hw - 14, hw + 14, hw + wt - 14]) { g.beginPath(); g.arc(xx, y, 3.5, 0, TAU); g.fill(); }
  // pipes on the wall
  g.lineCap = 'round';
  for (const [x1, y1, x2, y2] of [[-hw - 50, -hh - 36, hw + 50, -hh - 36], [-hw - 50, hh + 36, hw + 50, hh + 36], [-hw - 36, -hh - 50, -hw - 36, hh + 50], [hw + 36, -hh - 50, hw + 36, hh + 50]]) {
    g.strokeStyle = '#17120f'; g.lineWidth = 16; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = '#5a4a3d'; g.lineWidth = 10; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = 'rgba(255,200,150,0.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x1 - 2, y1 - 2); g.lineTo(x2 - 2, y2 - 2); g.stroke();
  }
  // gears at the corners and mid-walls
  const gears = [[-hw - 20, -hh - 20, 70, 16], [hw + 20, -hh - 20, 56, 14], [-hw - 20, hh + 20, 56, 14], [hw + 20, hh + 20, 70, 16], [0, -hh - 48, 40, 12], [0, hh + 48, 40, 12], [-hw - 48, 0, 36, 10], [hw + 48, 0, 36, 10]];
  for (const [x, y, r, n] of gears) {
    gearPath(g, x, y, r, n, 11, r * 0.28); g.fillStyle = '#2f2823'; g.fill('evenodd');
    g.strokeStyle = '#6b5a4a'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = 'rgba(255,170,100,0.25)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 0.62, 0, TAU); g.stroke();
    for (let i = 0; i < 4; i++) { const an = (i / 4) * TAU + 0.4; g.beginPath(); g.moveTo(x + cos(an) * r * 0.3, y + sin(an) * r * 0.3); g.lineTo(x + cos(an) * r * 0.6, y + sin(an) * r * 0.6); g.stroke(); }
  }
  // chains and banners hanging on the north wall
  for (let i = -3; i <= 3; i++) if (i) drawChain(g, i * 300 - 60, -hh - 56, i * 300 + 60, -hh - 56, 26, 11, '#8a7a6a');
  for (const bx of [-480, 480]) {
    g.fillStyle = '#6c1a1a'; g.beginPath(); g.moveTo(bx - 28, -hh - 66); g.lineTo(bx + 28, -hh - 66); g.lineTo(bx + 28, -hh - 8); g.lineTo(bx, -hh - 22); g.lineTo(bx - 28, -hh - 8); g.closePath(); g.fill();
    g.strokeStyle = '#e0b060'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#e0b060'; g.beginPath(); g.moveTo(bx, -hh - 56); g.lineTo(bx + 11, -hh - 46); g.lineTo(bx, -hh - 28); g.lineTo(bx - 11, -hh - 46); g.closePath(); g.fill();
  }

  platformBegin(c, { under: '#050302', edge: '#2a221d', glow: 'rgba(255,140,60,0.35)', glowBlur: 30, lift: 8 });

  // riveted iron plates
  const ps = 140;
  for (let y = -hh; y < hh; y += ps) {
    for (let x = -hw; x < hw; x += ps) {
      const v = rng.range(-7, 9);
      g.fillStyle = rgb(60 + v, 54 + v, 50 + v); g.fillRect(x + 2, y + 2, ps - 4, ps - 4);
      const gr = g.createLinearGradient(x, y, x + ps, y + ps);
      gr.addColorStop(0, 'rgba(255,230,200,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0.2)');
      g.fillStyle = gr; g.fillRect(x + 2, y + 2, ps - 4, ps - 4);
      g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 2.5; g.strokeRect(x + 1, y + 1, ps - 2, ps - 2);
      g.strokeStyle = 'rgba(255,220,180,0.12)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 3, y + ps - 3); g.lineTo(x + 3, y + 3); g.lineTo(x + ps - 3, y + 3); g.stroke();
      for (const [rx, ry] of [[14, 14], [ps - 14, 14], [14, ps - 14], [ps - 14, ps - 14]]) {
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.arc(x + rx + 1.5, y + ry + 2, 4.5, 0, TAU); g.fill();
        g.fillStyle = '#7b6e63'; g.beginPath(); g.arc(x + rx, y + ry, 4.2, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(x + rx - 1.2, y + ry - 1.2, 1.4, 0, TAU); g.fill();
      }
      if (rng.chance(0.4)) { g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + rng.range(20, 120), y + rng.range(20, 120)); g.lineTo(x + rng.range(20, 120), y + rng.range(20, 120)); g.stroke(); }
    }
  }
  for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${rng.pick(['0,0,0', '140,80,40'])},${rng.range(0.03, 0.08)})`; g.fillRect(rng.range(-hw, hw), rng.range(-hh, hh), rng.range(2, 14), rng.range(1, 4)); }
  // glowing heat seams
  const gx = [];
  for (let x = -hw; x <= hw; x += ps) gx.push(x);
  for (let k = 0; k < 14; k++) {
    const vertical = rng.chance(0.5);
    const line = vertical ? rng.pick(gx) : -hh + ps * rng.int(0, Math.floor((hh * 2) / ps));
    const start = rng.range(-(vertical ? hh : hw), 0); const end = start + rng.range(ps, ps * 4);
    const al = rng.range(0.4, 0.9);
    for (const [lw, col] of [[10, `rgba(255,90,20,${0.08 * al})`], [4, `rgba(255,120,30,${0.25 * al})`], [1.6, `rgba(255,190,90,${0.8 * al})`]]) {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
      if (vertical) { g.moveTo(line, start); g.lineTo(line, end); } else { g.moveTo(start, line); g.lineTo(end, line); }
      g.stroke();
    }
  }
  // floor grates
  for (const [gx0, gy0] of [[-hw + 3 * ps, -hh + ps], [hw - 4 * ps, hh - 2 * ps], [-hw + 3 * ps, hh - 2 * ps], [hw - 4 * ps, -hh + ps]]) {
    const ok = a.obstacles.every((o) => Math.hypot(o.x - (gx0 + ps), o.y - (gy0 + ps / 2)) > o.r + 80);
    if (!ok) continue;
    g.fillStyle = '#0b0807'; g.fillRect(gx0 + 12, gy0 + 22, ps * 2 - 24, ps - 44);
    g.strokeStyle = '#6b5e52'; g.lineWidth = 4; g.strokeRect(gx0 + 12, gy0 + 22, ps * 2 - 24, ps - 44);
    g.strokeStyle = 'rgba(255,110,40,0.35)'; g.lineWidth = 3;
    for (let k = 1; k < 9; k++) { g.beginPath(); g.moveTo(gx0 + 12 + k * ((ps * 2 - 24) / 9), gy0 + 24); g.lineTo(gx0 + 12 + k * ((ps * 2 - 24) / 9), gy0 + ps - 24); g.stroke(); }
  }
  glowRgb(g, 0, 0, 640, '255,120,40', 0.1);
  drawTerrainBases(c);

  // forge-heart under the Relic
  const zr = a.relic.zoneRadius;
  g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.arc(4, 6, zr + 50, 0, TAU); g.fill();
  const fh = g.createRadialGradient(0, 0, 10, 0, 0, zr + 46);
  fh.addColorStop(0, '#15181d'); fh.addColorStop(0.6, '#2a2f37'); fh.addColorStop(1, '#4a4f58');
  g.fillStyle = fh; g.beginPath(); g.arc(0, 0, zr + 46, 0, TAU); g.fill();
  g.strokeStyle = '#6f757e'; g.lineWidth = 6; g.stroke();
  gearPath(g, 0, 0, zr + 4, 28, 14, 0); g.strokeStyle = 'rgba(255,170,100,0.5)'; g.lineWidth = 2.5; g.stroke();
  for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 4; g.beginPath(); g.moveTo(cos(an) * 34, sin(an) * 34); g.lineTo(cos(an) * (zr - 6), sin(an) * (zr - 6)); g.stroke(); }
  g.strokeStyle = 'rgba(140,170,200,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, zr * 0.5, 0, TAU); g.stroke();
  drawWards(c, { tick: 'line', ticks: 12 });
  g.restore();

  // rim: heavy iron lip
  rimStroke(c, 12, 3.5, '#4b3a2a', '#ffad6b');
  g.fillStyle = 'rgba(255,140,60,0.5)';
  for (let x = -hw + 70; x < hw; x += 140) for (const sy of [-1, 1]) { g.beginPath(); g.arc(x, sy * (hh + 1), 3.5, 0, TAU); g.fill(); }
}

/* ====================================================================== */
/* entry point                                                            */
/* ====================================================================== */

const BUILDERS = {
  dawnspire: buildDawnspire,
  moonveil: buildMoonveil,
  verdant: buildVerdant,
  cinderfall: buildCinderfall,
  stormcrown: buildStormcrown,
  stillwater: buildStillwater,
  ironhold: buildIronhold,
};
const SEEDS = { dawnspire: 2024, moonveil: 3101, verdant: 4202, cinderfall: 5303, stormcrown: 6404, stillwater: 7505, ironhold: 8606 };

/**
 * Draws the static background of `arena` into `g`, which must already be scaled and
 * translated so that world (0,0) is the centre of a W x H world-unit canvas.
 */
export function buildRealmCache(g, arena, W, H, margin = 260) {
  const th = resolveTheme(arena);
  const id = BUILDERS[th.id] ? th.id : 'dawnspire';
  const c = makeCtx(g, arena, W, H, margin, SEEDS[id]);
  g.save();
  g.lineCap = 'butt'; g.lineJoin = 'miter'; g.shadowBlur = 0;
  BUILDERS[id](c);
  g.restore();
}

/* ====================================================================== */
/* obstacles (per frame, cheap)                                           */
/* ====================================================================== */

function pillarObs(ctx, o) {
  dropShadow(ctx, o.x + 8, o.y + 12, o.r * 1.05, o.r * 0.85);
  const g = ctx.createRadialGradient(o.x - o.r * 0.3, o.y - o.r * 0.3, o.r * 0.1, o.x, o.y, o.r);
  g.addColorStop(0, '#8a7fb4'); g.addColorStop(0.6, '#5c5283'); g.addColorStop(1, '#3a3256');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#d9bd7e'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,225,150,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.62, 0, TAU); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const an = (i / 6) * TAU + o.x;
    ctx.beginPath(); ctx.moveTo(o.x + cos(an) * o.r * 0.62, o.y + sin(an) * o.r * 0.62); ctx.lineTo(o.x + cos(an) * o.r * 0.85, o.y + sin(an) * o.r * 0.85); ctx.stroke();
  }
}

function stoneObs(ctx, o, t) {
  const r = o.r; const seed = o.x * 0.13 + o.y * 0.07;
  dropShadow(ctx, o.x + r * 0.45, o.y + r * 0.55, r * 1.15, r * 0.8, 0.4);
  const pts = []; const top = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU; const rr = r * (0.86 + 0.2 * hash(seed + i));
    pts.push([o.x + cos(a) * rr, o.y + sin(a) * rr]);
    top.push([o.x + cos(a) * rr * 0.8 - r * 0.08, o.y + sin(a) * rr * 0.8 - r * 0.2]);
  }
  polyPath(ctx, pts); ctx.fillStyle = '#272e52'; ctx.fill();
  ctx.strokeStyle = '#0e1230'; ctx.lineWidth = 2.5; ctx.stroke();
  const g = ctx.createLinearGradient(o.x - r, o.y - r, o.x + r * 0.6, o.y + r * 0.8);
  g.addColorStop(0, '#9aa6d6'); g.addColorStop(0.55, '#5a6698'); g.addColorStop(1, '#394370');
  polyPath(ctx, top); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(210,222,255,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(15,20,50,0.5)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(top[1][0], top[1][1]); ctx.lineTo(o.x, o.y - r * 0.1); ctx.lineTo(top[5][0], top[5][1]); ctx.stroke();
  ctx.fillStyle = 'rgba(70,120,110,0.5)';
  for (let i = 0; i < 3; i++) { const a = hash(seed + i * 5) * TAU; ctx.beginPath(); ctx.arc(o.x + cos(a) * r * 0.75, o.y + sin(a) * r * 0.75 + r * 0.1, r * 0.16, 0, TAU); ctx.fill(); }
  // glowing rune
  const p = 0.5 + 0.5 * sin(t * 1.4 + seed);
  ctx.strokeStyle = `rgba(185,162,255,${0.4 + 0.5 * p})`; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  const cx = o.x - r * 0.06; const cy = o.y - r * 0.22;
  ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.32); ctx.lineTo(cx, cy + r * 0.32); ctx.moveTo(cx - r * 0.2, cy - r * 0.1); ctx.lineTo(cx, cy + r * 0.05); ctx.lineTo(cx + r * 0.2, cy - r * 0.15);
  ctx.moveTo(cx - r * 0.18, cy + r * 0.2); ctx.lineTo(cx + r * 0.18, cy + r * 0.2); ctx.stroke();
  ctx.lineCap = 'butt';
}

function treeObs(ctx, o, t) {
  const r = o.r; const seed = o.x * 0.17 + o.y * 0.05;
  const sway = sin(t * 0.9 + seed) * 2.4; const sway2 = cos(t * 0.7 + seed) * 1.6;
  dropShadow(ctx, o.x + 14, o.y + 18, r * 1.3, r * 1.05, 0.38);
  // trunk base ring (bark) peeking out below the canopy
  ctx.fillStyle = '#2b1d0e'; ctx.beginPath(); ctx.arc(o.x, o.y + r * 0.1, r * 0.55, 0, TAU); ctx.fill();
  // canopy: dark underlayer, mid lobes, light lobes
  const lobes = 8;
  for (let layer = 0; layer < 3; layer++) {
    const col = ['#12331b', '#1f5a2a', '#3f8a3c'][layer];
    const lr = r * [0.62, 0.55, 0.4][layer]; const ring = r * [0.55, 0.5, 0.38][layer];
    const ox = sway * layer * 0.5 - layer * r * 0.06; const oy = sway2 * layer * 0.4 - layer * r * 0.1;
    ctx.fillStyle = col;
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * TAU + seed + layer * 0.4;
      ctx.beginPath(); ctx.arc(o.x + ox + cos(a) * ring, o.y + oy + sin(a) * ring, lr, 0, TAU); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(o.x + ox, o.y + oy, ring + lr * 0.3, 0, TAU); ctx.fill();
  }
  // leaf speckle
  for (let i = 0; i < 10; i++) {
    const a = hash(seed + i * 3) * TAU; const d = r * (0.2 + 0.7 * hash(seed + i * 7));
    ctx.fillStyle = i % 2 ? 'rgba(190,240,120,0.5)' : 'rgba(20,70,30,0.5)';
    ctx.beginPath(); ctx.arc(o.x + cos(a) * d + sway * 0.5, o.y + sin(a) * d - r * 0.1, 3.5, 0, TAU); ctx.fill();
  }
  // trunk rings seen through the canopy gap
  ctx.fillStyle = '#6b4a26'; ctx.beginPath(); ctx.arc(o.x + sway * 0.5, o.y - r * 0.1, r * 0.3, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2b1d0e'; ctx.lineWidth = 1.6;
  for (const k of [0.3, 0.2, 0.1]) { ctx.beginPath(); ctx.arc(o.x + sway * 0.5, o.y - r * 0.1, r * k, 0, TAU); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,230,160,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(o.x + sway * 0.5, o.y - r * 0.1, r * 0.3, 3.6, 4.7); ctx.stroke();
}

function basaltObs(ctx, o, t) {
  const r = o.r; const seed = o.x * 0.11 + o.y * 0.09;
  const pulse = 0.5 + 0.5 * sin(t * 2.2 + seed);
  // heat glow on the floor around the shards
  const gl = ctx.createRadialGradient(o.x, o.y + 4, r * 0.5, o.x, o.y + 4, r * 1.6);
  gl.addColorStop(0, `rgba(255,100,30,${0.22 + 0.12 * pulse})`); gl.addColorStop(1, 'rgba(255,100,30,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(o.x, o.y + 4, r * 1.6, 0, TAU); ctx.fill();
  dropShadow(ctx, o.x + 8, o.y + 12, r * 1.05, r * 0.8, 0.5);
  // main shard: hexagon base rising to an off-centre apex, facets in obsidian shades
  const n = 7; const base = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.3; const rr = r * (0.92 + 0.12 * hash(seed + i)); base.push([o.x + cos(a) * rr, o.y + sin(a) * rr * 0.9]); }
  const apex = [o.x + r * 0.1, o.y - r * 1.15];
  for (let i = 0; i < n; i++) {
    const b1 = base[i]; const b2 = base[(i + 1) % n];
    const lum = 0.5 + 0.5 * cos(((i + 0.5) / n) * TAU - 2.4);
    ctx.fillStyle = rgb(14 + lum * 62, 12 + lum * 52, 20 + lum * 72);
    ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(apex[0], apex[1]); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = `rgba(255,${110 + 60 * pulse | 0},50,0.55)`; ctx.lineWidth = 1.4; ctx.stroke();
  }
  // glossy glint
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(apex[0] - 3, apex[1] + 8); ctx.lineTo(o.x - r * 0.42, o.y - r * 0.2); ctx.stroke();
  // small satellite shards
  for (let k = 0; k < 2; k++) {
    const sx = o.x + (k ? 1 : -1) * r * 0.8; const sy = o.y + r * 0.28;
    ctx.fillStyle = '#17121c'; ctx.beginPath(); ctx.moveTo(sx - r * 0.2, sy + r * 0.2); ctx.lineTo(sx, sy - r * 0.55); ctx.lineTo(sx + r * 0.22, sy + r * 0.2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,50,0.6)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
}

function spireObs(ctx, o, t) {
  const r = o.r; const seed = o.x * 0.05 + o.y * 0.03;
  const pulse = 0.5 + 0.5 * sin(t * 2 + seed * 3);
  dropShadow(ctx, o.x + r * 0.55, o.y + r * 0.7, r * 1.25, r * 0.75, 0.4);
  const gl = ctx.createRadialGradient(o.x, o.y, r * 0.4, o.x, o.y, r * 1.8);
  gl.addColorStop(0, `rgba(90,210,255,${0.16 + 0.1 * pulse})`); gl.addColorStop(1, 'rgba(90,210,255,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(o.x, o.y, r * 1.8, 0, TAU); ctx.fill();
  const base = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + PI / 6; base.push([o.x + cos(a) * r * 0.98, o.y + sin(a) * r * 0.85]); }
  const apex = [o.x, o.y - r * 1.65];
  // back faces first
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 6; i++) {
      const b1 = base[i]; const b2 = base[(i + 1) % 6];
      const front = (b1[1] + b2[1]) / 2 > o.y - 1;
      if (front !== (pass === 1)) continue;
      const lum = 0.5 + 0.5 * cos(((i + 0.5) / 6) * TAU + PI / 6 - 2.2);
      ctx.fillStyle = rgb(30 + lum * 110, 90 + lum * 130, 140 + lum * 100);
      ctx.beginPath(); ctx.moveTo(b1[0], b1[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(apex[0], apex[1]); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(220,248,255,0.65)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  const core = ctx.createLinearGradient(o.x, o.y, apex[0], apex[1]);
  core.addColorStop(0, 'rgba(180,240,255,0)'); core.addColorStop(1, `rgba(230,252,255,${0.5 + 0.4 * pulse})`);
  ctx.strokeStyle = core; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(o.x, o.y + r * 0.2); ctx.lineTo(apex[0], apex[1]); ctx.stroke();
  ctx.fillStyle = `rgba(230,252,255,${0.7 + 0.3 * pulse})`; ctx.beginPath(); ctx.arc(apex[0], apex[1], 3.2, 0, TAU); ctx.fill();
  // occasional arc of lightning off the tip
  const slot = Math.floor(t * 9 + seed * 50);
  if (hash(slot * 1.7 + seed) > 0.86) {
    ctx.strokeStyle = 'rgba(220,250,255,0.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(apex[0], apex[1]);
    for (let k = 1; k <= 4; k++) ctx.lineTo(apex[0] + (hash(slot + k * 3 + seed) - 0.5) * 34 * k * 0.6, apex[1] - k * 8);
    ctx.stroke();
  }
}

function coralObs(ctx, o, t) {
  const r = o.r; const seed = o.x * 0.09 + o.y * 0.06;
  dropShadow(ctx, o.x + 8, o.y + 12, r * 1.1, r * 0.85, 0.3);
  // sandy mound
  ctx.fillStyle = 'rgba(214,190,140,0.45)'; ctx.beginPath(); ctx.ellipse(o.x, o.y + r * 0.2, r * 1.05, r * 0.8, 0, 0, TAU); ctx.fill();
  const pal = ['#ff7fae', '#ff9fc8', '#c78bff', '#9b7dff', '#ffb27a'];
  ctx.lineCap = 'round';
  const arms = 9;
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * TAU + seed; const base = r * (0.2 + 0.45 * hash(seed + i * 2));
    let x = o.x + cos(a) * base; let y = o.y + sin(a) * base * 0.8 + r * 0.2;
    let an = -PI / 2 + (cos(a) * 0.7);
    const col = pal[(i + Math.floor(seed)) % pal.length] || pal[0];
    const segs = 4; const sw = sin(t * 1.3 + seed + i) * 0.07;
    for (let k = 0; k < segs; k++) {
      const l = r * 0.34;
      const nx = x + cos(an + sw * k) * l; const ny = y + sin(an + sw * k) * l;
      ctx.strokeStyle = 'rgba(40,10,40,0.35)'; ctx.lineWidth = (segs - k) * 2.2 + 3; ctx.beginPath(); ctx.moveTo(x + 2, y + 3); ctx.lineTo(nx + 2, ny + 3); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = (segs - k) * 2.2 + 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      x = nx; y = ny; an += (i % 2 ? 0.35 : -0.35);
    }
    ctx.fillStyle = '#fff1f6'; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(o.x - r * 0.2, o.y - r * 0.2, r * 0.25, 0, TAU); ctx.fill();
  ctx.lineCap = 'butt';
}

function anvilObs(ctx, o, t) {
  const r = o.r; const dir = o.x > 0 ? -1 : 1; const hot = 0.5 + 0.5 * sin(t * 1.5 + o.x * 0.02 + o.y * 0.03);
  dropShadow(ctx, o.x + 8, o.y + r * 0.9, r * 1.15, r * 0.6, 0.45);
  const w = r * 1.75; const h = r * 1.35; const x0 = o.x - w / 2; const y0 = o.y - h / 2 - 4;
  // front face (dark), then top face
  roundRectPath(ctx, x0, y0 + 8, w, h, 7); ctx.fillStyle = '#161210'; ctx.fill();
  roundRectPath(ctx, x0, y0, w, h * 0.82, 7);
  const g = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
  g.addColorStop(0, '#8a7f76'); g.addColorStop(0.5, '#5a524b'); g.addColorStop(1, '#3a3430');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#1a1411'; ctx.lineWidth = 2.2; ctx.stroke();
  // horn
  ctx.fillStyle = '#6b625a'; ctx.beginPath();
  const hx = o.x + dir * w / 2; ctx.moveTo(hx, y0 + 6); ctx.lineTo(hx + dir * r * 0.5, y0 + h * 0.3); ctx.lineTo(hx, y0 + h * 0.6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1a1411'; ctx.stroke();
  // working surface with ember heat
  ctx.fillStyle = `rgba(255,130,50,${0.14 + 0.16 * hot})`; ctx.fillRect(x0 + 8, y0 + 5, w - 16, 7);
  ctx.strokeStyle = `rgba(255,150,70,${0.4 + 0.4 * hot})`; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x0 + 8, y0 + 5); ctx.lineTo(x0 + w - 8, y0 + 5); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x0 + 6, y0 + 2, w * 0.4, 2.5);
  ctx.fillStyle = '#9a8c7e';
  for (const [rx, ry] of [[0.15, 0.55], [0.85, 0.55]]) { ctx.beginPath(); ctx.arc(x0 + w * rx, y0 + h * ry, 2.6, 0, TAU); ctx.fill(); }
}

/** Draws one obstacle (kind: pillar|stone|tree|basalt|spire|coral|anvil) with a ground shadow. */
export function drawObstacle(ctx, o, theme, t = 0) {
  switch (o.kind) {
    case 'stone': stoneObs(ctx, o, t); break;
    case 'tree': treeObs(ctx, o, t); break;
    case 'basalt': basaltObs(ctx, o, t); break;
    case 'spire': spireObs(ctx, o, t); break;
    case 'coral': coralObs(ctx, o, t); break;
    case 'anvil': anvilObs(ctx, o, t); break;
    default: pillarObs(ctx, o, t);
  }
}

/* ====================================================================== */
/* animated terrain overlays                                              */
/* ====================================================================== */

function mistFx(ctx, tr, t) {
  const { x, y, r } = tr; const seed = x * 0.37 + y * 0.11;
  const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(205,218,255,0.22)'); g.addColorStop(0.7, 'rgba(185,200,250,0.13)'); g.addColorStop(1, 'rgba(180,195,245,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  for (let i = 0; i < 8; i++) {
    const dirn = i % 2 ? 1 : -1;
    const a = hash(seed + i) * TAU + t * (0.05 + 0.05 * hash(seed + i * 2)) * dirn;
    const d = r * (0.12 + 0.6 * hash(seed + i * 3));
    const wx = x + cos(a) * d; const wy = y + sin(a) * d * 0.85;
    const rx = r * (0.34 + 0.22 * hash(seed + i * 5)); const ry = r * 0.14;
    ctx.fillStyle = 'rgba(225,232,255,0.07)';
    ctx.beginPath(); ctx.ellipse(wx, wy, rx, ry, a + PI / 2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(235,240,255,0.06)';
    ctx.beginPath(); ctx.ellipse(wx, wy, rx * 0.6, ry * 0.6, a + PI / 2, 0, TAU); ctx.fill();
  }
  ctx.setLineDash([10, 14]); ctx.lineDashOffset = -t * 8;
  ctx.strokeStyle = 'rgba(215,225,255,0.34)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r * 0.97, 0, TAU); ctx.stroke();
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
}

function brambleFx(ctx, tr, t) {
  const { x, y, r } = tr; const seed = x * 0.21 + y * 0.13;
  ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const a = hash(seed + i) * TAU; const d = r * Math.sqrt(hash(seed + i * 3 + 1)) * 0.92;
    const bx = x + cos(a) * d; const by = y + sin(a) * d;
    const sw = sin(t * 1.3 + i) * 0.1;
    for (let k = 0; k < 3; k++) {
      const an = a + 1.1 + k * 2.1 + hash(seed + i * 7 + k) + sw;
      const l = 14 + 12 * hash(seed + i * 5 + k);
      const tx = bx + cos(an) * l; const ty = by + sin(an) * l;
      ctx.strokeStyle = '#1d4a22'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.fillStyle = '#e8d890';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + cos(an + 1.9) * 7 + cos(an) * 5, ty + sin(an + 1.9) * 7 + sin(an) * 5); ctx.lineTo(tx + cos(an - 1.9) * 7 + cos(an) * 5, ty + sin(an - 1.9) * 7 + sin(an) * 5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e04a62'; ctx.beginPath(); ctx.arc(tx, ty, 2, 0, TAU); ctx.fill();
    }
  }
  ctx.lineCap = 'butt';
  ctx.setLineDash([7, 9]); ctx.strokeStyle = 'rgba(200,70,90,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r * 0.98, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
}

function bloomFx(ctx, tr, t) {
  const { x, y, r } = tr; const seed = x * 0.3 + y * 0.17;
  const p = 0.5 + 0.5 * sin(t * 1.8 + seed);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.05);
  g.addColorStop(0, `rgba(255,150,210,${0.22 + 0.16 * p})`); g.addColorStop(0.6, `rgba(140,255,170,${0.1 + 0.08 * p})`); g.addColorStop(1, 'rgba(140,255,170,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.05, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.15);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU; ctx.save(); ctx.rotate(a); ctx.translate(r * 0.42, 0);
    ctx.fillStyle = i % 2 ? 'rgba(255,200,230,0.55)' : 'rgba(255,150,205,0.55)';
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.2, r * 0.075, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
  ctx.restore();
  ctx.fillStyle = `rgba(255,236,180,${0.7 + 0.3 * p})`; ctx.beginPath(); ctx.arc(x, y, r * 0.09, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(190,255,200,${0.4 + 0.3 * p})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r * (0.98 + 0.02 * p), 0, TAU); ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const ph = frac(t * 0.25 + hash(seed + i)); const a = hash(seed + i * 4) * TAU; const d = r * 0.8 * hash(seed + i * 9);
    ctx.fillStyle = `rgba(255,230,240,${0.7 * sin(ph * PI)})`;
    ctx.beginPath(); ctx.arc(x + cos(a) * d, y + sin(a) * d - ph * 40, 2.2, 0, TAU); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function lavaFx(ctx, tr, t) {
  const { x, y, r } = tr; const seed = x * 0.19 + y * 0.07;
  const p = 0.5 + 0.5 * sin(t * 1.7 + seed);
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.55);
  halo.addColorStop(0, `rgba(255,110,30,${0.2 + 0.12 * p})`); halo.addColorStop(1, 'rgba(255,110,30,0)');
  ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, r * 1.55, 0, TAU); ctx.fill();
  const sh = ctx.createRadialGradient(x, y, r * 0.05, x, y, r);
  sh.addColorStop(0, `rgba(255,220,120,${0.22 + 0.16 * p})`); sh.addColorStop(1, 'rgba(255,90,20,0.06)');
  ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  // flowing surface
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const rr = r * (0.3 + 0.2 * k); const a0 = t * (0.25 + 0.1 * k) * (k % 2 ? -1 : 1) + seed + k;
    ctx.strokeStyle = `rgba(255,235,150,${0.3 + 0.2 * p})`; ctx.lineWidth = 3.5 - k * 0.6;
    ctx.beginPath(); ctx.arc(x, y, rr, a0, a0 + 1.1); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  // bright pulsing rim
  ctx.strokeStyle = `rgba(255,140,40,${0.75 + 0.25 * p})`; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = `rgba(255,240,170,${0.5 + 0.3 * p})`; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(x, y, r - 5, 0, TAU); ctx.stroke();
  // bubbles
  for (let i = 0; i < 6; i++) {
    const ph = frac(t * 0.33 + hash(seed + i * 2.3)); const a = hash(seed + i * 6) * TAU; const d = r * 0.78 * Math.sqrt(hash(seed + i * 11));
    const bx = x + cos(a) * d; const by = y + sin(a) * d; const br = 2 + 7 * sin(Math.min(1, ph / 0.85) * PI * 0.5);
    if (ph < 0.85) {
      ctx.strokeStyle = 'rgba(255,235,150,0.85)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,200,90,0.3)'; ctx.fill();
    } else {
      const k = (ph - 0.85) / 0.15; ctx.fillStyle = `rgba(255,220,120,${1 - k})`;
      for (let s = 0; s < 4; s++) { const sa = s * 1.57 + 0.5; ctx.beginPath(); ctx.arc(bx + cos(sa) * k * 12, by + sin(sa) * k * 12 - k * 6, 1.8, 0, TAU); ctx.fill(); }
    }
  }
}

function currentFx(ctx, tr, t) {
  const { x, y, r } = tr; const speed = (tr.speed || 100) / 100;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.lineCap = 'round';
  if (tr.swirl) {
    const dir = tr.swirl > 0 ? 1 : -1;
    for (let i = 0; i < 9; i++) {
      const rr = r * (0.16 + 0.8 * (i / 9)); const a0 = dir * t * 0.9 * speed * (170 / (rr + 90)) + i * 2.4;
      const len = 0.85 + 0.3 * hash(i);
      ctx.strokeStyle = `rgba(190,255,248,${0.28 + 0.3 * (1 - i / 9)})`; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(x, y, rr, dir > 0 ? a0 : a0 - len, dir > 0 ? a0 + len : a0); ctx.stroke();
      // chevron at the leading end
      const ae = dir > 0 ? a0 + len : a0 - len; const ex = x + cos(ae) * rr; const ey = y + sin(ae) * rr; const tan = ae + dir * PI / 2;
      ctx.beginPath(); ctx.moveTo(ex + cos(tan - 2.5) * 9, ey + sin(tan - 2.5) * 9); ctx.lineTo(ex + cos(tan) * 3, ey + sin(tan) * 3); ctx.lineTo(ex + cos(tan + 2.5) * 9, ey + sin(tan + 2.5) * 9); ctx.stroke();
    }
  } else {
    const vx = tr.vx || 0; const vy = tr.vy || 0; const l = Math.hypot(vx, vy) || 1; const dx = vx / l; const dy = vy / l;
    const px = -dy; const py = dx;
    for (let lane = -3; lane <= 3; lane++) {
      const off = (lane / 3.3) * r; const half = Math.sqrt(Math.max(1, r * r - off * off)); const span = half * 2 + 120;
      for (let s = 0; s < 2; s++) {
        const u = wrapv(t * 90 * speed + (lane + 4) * 53 + s * span * 0.5, span) - span / 2;
        const hx = x + px * off + dx * u; const hy = y + py * off + dy * u;
        ctx.strokeStyle = 'rgba(190,255,248,0.5)'; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(hx - dx * 38, hy - dy * 38); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(hx - dx * 9 + px * 8, hy - dy * 9 + py * 8); ctx.lineTo(hx + dx * 2, hy + dy * 2); ctx.lineTo(hx - dx * 9 - px * 8, hy - dy * 9 - py * 8); ctx.stroke();
      }
    }
  }
  ctx.restore();
  ctx.lineCap = 'butt';
  ctx.setLineDash([12, 12]); ctx.lineDashOffset = -t * 14; ctx.strokeStyle = 'rgba(170,255,245,0.55)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, r * 0.99, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.lineDashOffset = 0;
}

function ventFx(ctx, tr, match, t) {
  const { x, y, r } = tr;
  let heat = 0;
  if (match && match.zones) {
    for (const z of match.zones) {
      if (z.style !== 'vent') continue;
      if (Math.hypot(z.x - x, z.y - y) > Math.max(r, z.r) * 0.8) continue;
      const h = z.delay > 0 ? 0.3 + 0.7 * (1 - z.delay / (z.maxDelay || 1)) : 1;
      if (h > heat) heat = h;
    }
  }
  const pulse = 0.5 + 0.5 * sin(t * (3 + heat * 12) + x);
  const idle = 0.12 + 0.05 * sin(t * 0.8 + y);
  const k = Math.max(idle, heat * (0.7 + 0.3 * pulse));
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * (0.95 + 0.25 * heat));
  g.addColorStop(0, `rgba(255,120,40,${0.5 * k})`); g.addColorStop(0.7, `rgba(255,70,20,${0.25 * k})`); g.addColorStop(1, 'rgba(255,60,20,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * (0.95 + 0.25 * heat), 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(255,${120 + 80 * heat | 0},40,${0.18 + 0.75 * k})`; ctx.lineWidth = 3;
  for (let i = -4; i <= 4; i++) {
    const off = (i / 4.6) * r * 0.8; const hl = Math.sqrt(Math.max(0, (r * 0.8) ** 2 - off * off));
    ctx.beginPath(); ctx.moveTo(x - hl, y + off); ctx.lineTo(x + hl, y + off); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = `rgba(255,${100 + 90 * heat | 0},40,${0.35 + 0.65 * k})`; ctx.lineWidth = 4 + 3 * heat;
  ctx.beginPath(); ctx.arc(x, y, r * 0.97, 0, TAU); ctx.stroke();
  // wisps of steam
  for (let i = 0; i < 3 + Math.round(heat * 3); i++) {
    const ph = frac(t * (0.3 + heat * 0.5) + hash(x + i)); const sx = x + (hash(y + i * 3) - 0.5) * r * 0.9;
    ctx.fillStyle = `rgba(220,215,210,${0.16 * sin(ph * PI)})`; ctx.beginPath(); ctx.arc(sx, y - ph * 60, 8 + ph * 14, 0, TAU); ctx.fill();
  }
}

/** Animated overlays for every terrain circle of the arena (world space). `match` may be null. */
export function drawTerrainFx(ctx, arena, match, t = 0) {
  const list = arena && arena.terrain;
  if (!list) return;
  for (const tr of list) {
    switch (tr.type) {
      case 'mist': mistFx(ctx, tr, t); break;
      case 'bramble': brambleFx(ctx, tr, t); break;
      case 'bloom': bloomFx(ctx, tr, t); break;
      case 'lava': lavaFx(ctx, tr, t); break;
      case 'current': currentFx(ctx, tr, t); break;
      case 'vent': ventFx(ctx, tr, match, t); break;
      default: break;
    }
  }
}

/* ====================================================================== */
/* ambient foreground particles                                           */
/* ====================================================================== */

/**
 * Cheap realm-specific particles. Called with the world transform active; the particles
 * live on a lattice that wraps around the visible rectangle so density is constant.
 */
export function drawAmbient(ctx, arena, t, camera, cssW, cssH) {
  const th = resolveTheme(arena);
  const zoom = camera.zoomCss || 1;
  const vw = cssW / zoom; const vh = cssH / zoom;
  const m = 60;
  const x0 = camera.x - vw / 2 - m; const y0 = camera.y - vh / 2 - m;
  const tw = vw + m * 2; const th2 = vh + m * 2;
  const P = (i, dx, dy, bx = hash(i * 1.37), by = hash(i * 2.11 + 5)) => [x0 + wrapv(bx * tw + dx * t - x0, tw), y0 + wrapv(by * th2 + dy * t - y0, th2)];
  ctx.save();
  switch (th.id) {
    case 'cinderfall': {
      for (let i = 0; i < 30; i++) { // ash
        const [x, y] = P(i, 14 + hash(i) * 16, 18 + hash(i + 3) * 14);
        ctx.fillStyle = `rgba(190,180,175,${0.18 + 0.22 * hash(i + 7)})`; ctx.fillRect(x, y, 2 + hash(i + 2) * 2.5, 1.6 + hash(i + 5) * 1.6);
      }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 34; i++) { // embers
        const [x, y] = P(i + 100, 8 + sin(t + i) * 10, -(26 + hash(i + 9) * 40));
        const f = 0.5 + 0.5 * sin(t * 6 + i * 3);
        ctx.fillStyle = `rgba(255,${130 + hash(i) * 90 | 0},50,${0.35 + 0.5 * f})`; ctx.beginPath(); ctx.arc(x, y, 1.2 + hash(i + 4) * 2, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'verdant': {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 30; i++) {
        const [x, y] = P(i, sin(t * 0.6 + i) * 10, -(8 + hash(i) * 10));
        ctx.fillStyle = `rgba(${i % 3 ? '200,255,170' : '255,245,170'},${0.25 + 0.35 * (0.5 + 0.5 * sin(t * 2 + i))})`; ctx.beginPath(); ctx.arc(x, y + sin(t + i) * 4, 1.6 + hash(i + 2) * 1.8, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 12; i++) {
        const [x, y] = P(i + 50, 20 + hash(i) * 14, 16 + hash(i + 1) * 10);
        ctx.save(); ctx.translate(x + sin(t * 1.3 + i) * 12, y); ctx.rotate(t * 1.2 + i);
        ctx.fillStyle = i % 2 ? 'rgba(120,190,70,0.7)' : 'rgba(210,170,70,0.65)'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.8, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
      break;
    }
    case 'moonveil': {
      for (let i = 0; i < 5; i++) { // drifting mist veils
        const [x, y] = P(i + 200, 10 + i * 3, 0);
        ctx.fillStyle = 'rgba(210,220,255,0.035)'; ctx.beginPath(); ctx.ellipse(x, y, 260, 56, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(220,228,255,0.03)'; ctx.beginPath(); ctx.ellipse(x, y, 160, 34, 0, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 22; i++) { // fireflies
        const [x, y] = P(i, sin(t * 0.5 + i) * 18, cos(t * 0.4 + i * 2) * 14);
        const b = Math.max(0, sin(t * 1.6 + i * 2.7)); const fx = x + sin(t * 0.9 + i) * 12; const fy = y + cos(t * 0.7 + i) * 9;
        ctx.fillStyle = `rgba(210,255,150,${0.14 * b})`; ctx.beginPath(); ctx.arc(fx, fy, 8, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(240,255,190,${0.9 * b})`; ctx.beginPath(); ctx.arc(fx, fy, 1.7, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'stormcrown': {
      ctx.strokeStyle = 'rgba(190,225,255,0.28)'; ctx.lineWidth = 1.2; ctx.beginPath();
      for (let i = 0; i < 50; i++) { const [x, y] = P(i, -260, 640); ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 17); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(210,235,255,0.14)'; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const [x, y] = P(i + 300, 520, 0); ctx.moveTo(x, y); ctx.lineTo(x - 90, y + 2); }
      ctx.stroke();
      const slot = Math.floor(t * 7); const f = hash(slot * 1.31);
      if (f > 0.9) { ctx.fillStyle = `rgba(200,230,255,${(f - 0.9) * 1.5 * (1 - frac(t * 7))})`; ctx.fillRect(x0, y0, tw, th2); }
      break;
    }
    case 'stillwater': {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) { // shimmering shafts
        const sx = x0 + wrapv(hash(i + 40) * tw + t * 6, tw); const a = 0.035 + 0.03 * sin(t * 0.9 + i * 2);
        const gr = ctx.createLinearGradient(sx, y0, sx + 160, y0 + th2);
        gr.addColorStop(0, `rgba(190,255,245,${a * 1.6})`); gr.addColorStop(1, 'rgba(190,255,245,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(sx, y0); ctx.lineTo(sx + 90, y0); ctx.lineTo(sx + 330, y0 + th2); ctx.lineTo(sx + 120, y0 + th2); ctx.closePath(); ctx.fill();
      }
      for (let i = 0; i < 20; i++) { // plankton
        const [x, y] = P(i + 90, sin(t * 0.4 + i) * 8, -6);
        ctx.fillStyle = `rgba(200,255,240,${0.2 + 0.25 * sin(t * 2 + i)})`; ctx.beginPath(); ctx.arc(x, y, 1.3, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 26; i++) { // bubbles
        const [x, y] = P(i, sin(t + i) * 6, -(22 + hash(i) * 26)); const r = 2 + hash(i + 3) * 4.5;
        ctx.strokeStyle = 'rgba(215,255,250,0.6)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x + sin(t * 1.5 + i) * 5, y, r, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(x + sin(t * 1.5 + i) * 5 - r * 0.4, y - r * 0.4, 1.3, 1.3);
      }
      break;
    }
    case 'ironhold': {
      for (let i = 0; i < 8; i++) { // steam
        const [x, y] = P(i + 20, 6, -(14 + hash(i) * 12)); const ph = frac(y / th2);
        ctx.fillStyle = 'rgba(225,220,215,0.045)'; ctx.beginPath(); ctx.arc(x, y, 30 + ph * 40, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < 24; i++) { // sparks
        const [x, y] = P(i, 60 * (hash(i) - 0.4), -(60 + hash(i + 3) * 70)); const f = 0.4 + 0.6 * hash(i + 8 + Math.floor(t * 4));
        ctx.strokeStyle = `rgba(255,${160 + hash(i) * 70 | 0},60,${0.7 * f})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3 * (hash(i) - 0.4), y + 6); ctx.stroke();
      }
      break;
    }
    default: { // dawnspire: drifting gold motes
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 30; i++) {
        const [x, y] = P(i, sin(t * 0.3 + i) * 8, -(10 + hash(i) * 12));
        ctx.fillStyle = `rgba(255,${200 + hash(i) * 40 | 0},110,${0.2 + 0.4 * (0.5 + 0.5 * sin(t * 1.4 + i * 1.9))})`; ctx.beginPath(); ctx.arc(x, y, 1.3 + hash(i + 2) * 2, 0, TAU); ctx.fill();
      }
    }
  }
  ctx.restore();
}

/* ====================================================================== */
/* realm-select thumbnail                                                 */
/* ====================================================================== */

/**
 * Draws a thumbnail of `realm` (an entry of REALMS) onto `canvas` (about 320x200):
 * the static cache scaled down, obstacles/terrain, then Relic and ward markers.
 */
export function drawRealmPreview(canvas, realm) {
  const arena = realm.arena;
  const w = canvas.width || 320; const h = canvas.height || 200;
  const ctx = canvas.getContext('2d');
  const margin = 100;
  const W = (arena.halfW + margin) * 2; const H = (arena.halfH + margin) * 2;
  const sc = Math.min(1, 960 / W);
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(W * sc)); off.height = Math.max(1, Math.round(H * sc));
  const g = off.getContext('2d');
  g.scale(sc, sc); g.translate(W / 2, H / 2);
  buildRealmCache(g, arena.theme ? arena : { ...arena, theme: realm.theme }, W, H, margin);

  const s = Math.max(w / (arena.halfW * 2 + 120), h / (arena.halfH * 2 + 120));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(off, w / 2 - (W * s) / 2, h / 2 - (H * s) / 2, W * s, H * s);
  ctx.save();
  ctx.translate(w / 2, h / 2); ctx.scale(s, s);
  const view = { ...arena, theme: arena.theme || realm.theme };
  drawTerrainFx(ctx, view, null, 0);
  for (const o of arena.obstacles) drawObstacle(ctx, o, realm.theme, 0);
  for (const wd of arena.wards) {
    const col = wd.team === 0 ? '89,216,255' : '255,90,118';
    ctx.fillStyle = `rgba(${col},0.18)`; ctx.beginPath(); ctx.arc(wd.x, wd.y, wd.radius, 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(${col},0.95)`; ctx.lineWidth = 8 / s * 0.7; ctx.stroke();
    ctx.fillStyle = `rgba(${col},1)`; ctx.beginPath(); ctx.arc(wd.x, wd.y, wd.radius * 0.2, 0, TAU); ctx.fill();
  }
  const rx = arena.relic.x; const ry = arena.relic.y; const rr = arena.relic.zoneRadius;
  const gl = ctx.createRadialGradient(rx, ry, 0, rx, ry, rr * 1.4);
  gl.addColorStop(0, 'rgba(255,255,255,0.85)'); gl.addColorStop(0.3, 'rgba(255,225,140,0.45)'); gl.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(rx, ry, rr * 1.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,225,150,0.85)'; ctx.lineWidth = 5 / s * 0.7; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.moveTo(rx, ry - rr * 0.38); ctx.lineTo(rx + rr * 0.2, ry); ctx.lineTo(rx, ry + rr * 0.38); ctx.lineTo(rx - rr * 0.2, ry); ctx.closePath(); ctx.fill();
  ctx.restore();
  // soft vignette so card text stays readable
  const vg = ctx.createLinearGradient(0, h * 0.55, 0, h);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.4)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
}
