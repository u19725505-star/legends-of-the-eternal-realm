/**
 * Procedural champion silhouettes (Canvas 2D). Each champion is drawn from
 * simple shapes so no image assets are required. The unit faces +x in local
 * space; the caller rotates the context by `unit.facing`.
 */

import { TAU, mixColor, clamp, lerp, easeOutCubic } from '../core/util.js';
import { hasStatus } from '../game/combat.js';

export const TEAM_COLORS = ['#59d8ff', '#ff5a76'];

/** Palette after cosmetics (player) and Hollow-Court corruption (enemy team). */
export function unitPalette(u) {
  const base = u.champ.palette;
  if (u.team === 1) {
    return { primary: mixColor(base.primary, '#5a1030', 0.5), secondary: mixColor(base.secondary, '#ffb0c0', 0.4), dark: mixColor(base.dark, '#1a0510', 0.5), glow: '#ff6a86' };
  }
  if (u.isPlayer && u.cosmetics && u.cosmetics.skinColor) {
    const c = u.cosmetics.skinColor;
    return { primary: c, secondary: base.secondary, dark: mixColor(c, '#000000', 0.55), glow: c };
  }
  return base;
}

function bodyGradient(ctx, r, pal) {
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, pal.secondary);
  g.addColorStop(0.45, pal.primary);
  g.addColorStop(1, pal.dark);
  return g;
}

/**
 * Draws one unit. Health bars / names are drawn separately (drawUnitHud).
 * @param {number} t seconds (animation clock)
 * @param {number} viewerTeam team of the local player (for stealth visibility)
 */
export function drawUnit(ctx, u, t, viewerTeam) {
  const r = u.radius;
  const pal = unitPalette(u);
  const stealth = hasStatus(u, 'stealth');
  let alpha = 1;
  if (stealth) alpha = u.team === viewerTeam ? 0.45 : 0.13;
  if (!u.alive) return;

  ctx.save();
  ctx.translate(u.x, u.y);
  ctx.globalAlpha = alpha;

  // ground shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, r * 0.55, r * 1.05, r * 0.6, 0, 0, TAU); ctx.fill();
  const teamColor = TEAM_COLORS[u.team];
  ctx.lineWidth = u.isPlayer ? 3.5 : 2.5;
  ctx.strokeStyle = teamColor;
  ctx.shadowColor = teamColor;
  ctx.shadowBlur = 8;
  if (u.team === 1) ctx.setLineDash([7, 5]); // dashed ring = Hollow Court: team is not colour-only
  ctx.beginPath(); ctx.arc(0, 0, r + 5, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  if (u.isPlayer) {
    ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.3 * Math.sin(t * 5)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r + 10, 0, TAU); ctx.stroke();
  }

  // body animation: gentle bob while walking
  const bob = u.moving ? Math.sin(u.anim * 2) * 0.05 : Math.sin(t * 2 + u.id) * 0.015;
  ctx.rotate(u.facing);
  ctx.scale(1 + bob, 1 - bob);

  const atk = u.atkAnim > 0 ? u.atkAnim / 0.22 : 0;
  const cast = u.castAnim > 0 ? u.castAnim / 0.35 : 0;

  (CHAMPION_DRAWERS[u.champId] || drawGeneric)(ctx, u, r, pal, atk, cast, t);

  // Hollow Court sigil on enemy champions
  if (u.team === 1) {
    ctx.fillStyle = 'rgba(20,0,10,0.85)';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff4468';
    ctx.shadowColor = '#ff4468'; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.13, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
  }

  if (u.hitFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(u.hitFlash / 0.12) * 0.55})`;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // shields / invulnerability bubbles (not rotated)
  if (u.shields.length || hasStatus(u, 'invuln') || hasStatus(u, 'dr')) {
    ctx.save();
    ctx.translate(u.x, u.y);
    const inv = hasStatus(u, 'invuln');
    ctx.strokeStyle = inv ? `rgba(255,255,255,${0.5 + 0.3 * Math.sin(t * 14)})` : u.shields.length ? 'rgba(190,235,255,0.85)' : 'rgba(255,220,140,0.7)';
    ctx.fillStyle = inv ? 'rgba(255,255,255,0.08)' : u.shields.length ? 'rgba(160,220,255,0.12)' : 'rgba(255,210,120,0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r + 14, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

const CHAMPION_DRAWERS = {
  auren: drawAuren,
  nyriel: drawNyriel,
  thorne: drawThorne,
  sorrel: drawSorrel,
  zephyra: drawZephyra,
  ilyra: drawIlyra,
  dunmar: drawDunmar,
};

/** Fallback for champions without a bespoke drawing: a glowing orb with an eye. */
function drawGeneric(ctx, u, r, pal, atk, cast, t) {
  ctx.fillStyle = bodyGradient(ctx, r, pal);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = pal.glow;
  ctx.beginPath(); ctx.arc(r * 0.45, 0, r * 0.2, 0, TAU); ctx.fill();
  if (cast > 0) { ctx.strokeStyle = `rgba(255,255,255,${cast})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 6 + (1 - cast) * 16, 0, TAU); ctx.stroke(); }
}

function drawAuren(ctx, u, r, pal, atk, cast, t) {
  // cape
  ctx.fillStyle = pal.dark;
  ctx.beginPath(); ctx.ellipse(-r * 0.55, 0, r * 0.9, r * 0.85, 0, 0, TAU); ctx.fill();
  // body
  ctx.fillStyle = bodyGradient(ctx, r, pal);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2; ctx.stroke();
  // pauldrons
  ctx.fillStyle = pal.primary;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(r * 0.1, s * r * 0.85, r * 0.42, 0, TAU); ctx.fill(); ctx.stroke(); }
  // helmet + plume
  ctx.fillStyle = pal.secondary;
  ctx.beginPath(); ctx.arc(r * 0.2, 0, r * 0.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = u.team === 1 ? '#a01844' : '#d8452e';
  ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.18); ctx.quadraticCurveTo(-r * 1.1, 0, -r * 0.1, r * 0.18); ctx.fill();
  // tower shield (left hand)
  ctx.save();
  ctx.translate(r * 0.85, -r * 0.95);
  ctx.rotate(-0.25);
  ctx.fillStyle = pal.primary;
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 0.15, -r * 0.55); ctx.lineTo(r * 0.55, -r * 0.35); ctx.lineTo(r * 0.55, r * 0.45); ctx.lineTo(-r * 0.15, r * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = pal.secondary;
  ctx.beginPath(); ctx.arc(r * 0.2, 0, r * 0.2, 0, TAU); ctx.fill();
  ctx.restore();
  // sword swing (right hand)
  const swing = atk > 0 ? (atk - 0.5) * 2.4 : 0.35;
  ctx.save();
  ctx.translate(r * 0.55, r * 0.9);
  ctx.rotate(-swing);
  ctx.fillStyle = '#f4f7ff';
  ctx.shadowColor = pal.glow; ctx.shadowBlur = atk > 0 ? 14 : 4;
  ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(r * 2.0, -2); ctx.lineTo(r * 2.3, 0); ctx.lineTo(r * 2.0, 2); ctx.lineTo(0, 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = pal.dark; ctx.shadowBlur = 0; ctx.fillRect(-2, -6, 6, 12);
  ctx.restore();
  if (cast > 0) { ctx.strokeStyle = `rgba(255,230,150,${cast})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 6 + (1 - cast) * 16, 0, TAU); ctx.stroke(); }
}

function drawNyriel(ctx, u, r, pal, atk, cast, t) {
  // cloak tail
  const wave = Math.sin(u.anim * 2 + t * 4) * r * 0.35;
  ctx.fillStyle = pal.dark;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.9);
  ctx.quadraticCurveTo(-r * 1.6, -r * 0.5 + wave, -r * 2.6, wave * 1.4);
  ctx.quadraticCurveTo(-r * 1.6, r * 0.5 + wave, 0, r * 0.9);
  ctx.closePath(); ctx.fill();
  // body
  ctx.fillStyle = bodyGradient(ctx, r, pal);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2; ctx.stroke();
  // crescent mark on back
  ctx.strokeStyle = pal.secondary; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(-r * 0.35, 0, r * 0.45, Math.PI * 0.6, Math.PI * 1.4); ctx.stroke();
  // hood
  ctx.fillStyle = pal.dark;
  ctx.beginPath(); ctx.moveTo(r * 1.05, 0); ctx.quadraticCurveTo(r * 0.5, -r * 0.8, -r * 0.2, -r * 0.55); ctx.quadraticCurveTo(-r * 0.4, 0, -r * 0.2, r * 0.55); ctx.quadraticCurveTo(r * 0.5, r * 0.8, r * 1.05, 0); ctx.fill();
  // eyes
  ctx.fillStyle = u.team === 1 ? '#ff90a8' : '#baf4ff';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 6;
  ctx.beginPath(); ctx.arc(r * 0.62, -r * 0.18, 2, 0, TAU); ctx.arc(r * 0.62, r * 0.18, 2, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0;
  // crescent daggers
  const thrust = atk > 0 ? Math.sin((1 - atk) * Math.PI) * r * 0.9 : 0;
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(r * 0.7 + (s > 0 ? thrust : thrust * 0.4), s * r * 0.95);
    ctx.rotate(s * 0.35);
    ctx.strokeStyle = '#f2ecff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.shadowColor = pal.glow; ctx.shadowBlur = atk > 0 ? 12 : 4;
    ctx.beginPath(); ctx.arc(r * 0.35, -s * r * 0.15, r * 0.7, -0.9 * s - 0.5, 0.9 * s + 0.5, s < 0); ctx.stroke();
    ctx.restore();
  }
  ctx.shadowBlur = 0;
  if (cast > 0) { ctx.strokeStyle = `rgba(200,180,255,${cast})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 6 + (1 - cast) * 16, 0, TAU); ctx.stroke(); }
}

function drawThorne(ctx, u, r, pal, atk, cast, t) {
  // leaf cloak
  ctx.fillStyle = pal.dark;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i - 2.5) * 0.45 + Math.sin(t * 2 + i) * 0.05;
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(r * 1.15, 0, r * 0.75, r * 0.3, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // body
  ctx.fillStyle = bodyGradient(ctx, r, pal);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2; ctx.stroke();
  // bark belt
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.65, -1.2, 1.2); ctx.stroke();
  // head
  ctx.fillStyle = pal.secondary;
  ctx.beginPath(); ctx.arc(r * 0.25, 0, r * 0.45, 0, TAU); ctx.fill(); ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.5; ctx.stroke();
  // antlers
  ctx.strokeStyle = '#7a5530'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(r * 0.2, s * r * 0.3); ctx.lineTo(r * 0.8, s * r * 0.75); ctx.lineTo(r * 1.15, s * r * 0.7);
    ctx.moveTo(r * 0.6, s * r * 0.58); ctx.lineTo(r * 0.85, s * r * 0.2); ctx.stroke();
  }
  // staff with seed orb
  ctx.save();
  ctx.translate(r * 0.2, r * 1.0);
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-r * 0.6, 0); ctx.lineTo(r * 1.6, 0); ctx.stroke();
  const pulse = 0.7 + 0.3 * Math.sin(t * 5) + atk * 0.8;
  ctx.fillStyle = pal.glow; ctx.shadowColor = pal.glow; ctx.shadowBlur = 10 + atk * 14;
  ctx.beginPath(); ctx.arc(r * 1.7, 0, r * 0.3 * pulse, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.shadowBlur = 0;
  if (cast > 0) { ctx.strokeStyle = `rgba(150,255,170,${cast})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 6 + (1 - cast) * 16, 0, TAU); ctx.stroke(); }
}

function drawSorrel(ctx, u, r, pal, atk, cast, t) {
  const a0 = ctx.globalAlpha;
  const sway = Math.sin(u.anim * 2 + t * 4) * r * 0.3;
  ctx.lineCap = 'round';
  // ember glow
  ctx.globalAlpha = a0 * (0.14 + 0.05 * Math.sin(t * 6) + cast * 0.12);
  ctx.fillStyle = pal.glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, TAU); ctx.fill();
  ctx.globalAlpha = a0;
  // split coat tails
  ctx.fillStyle = pal.dark;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, s * r * 0.85);
    ctx.quadraticCurveTo(-r * 1.2, s * r * 0.9 + sway * 0.6, -r * 2.0, s * r * 0.5 + sway);
    ctx.quadraticCurveTo(-r * 1.2, s * r * 0.15 + sway * 0.3, 0, s * r * 0.1);
    ctx.fill();
  }
  // scarf
  ctx.strokeStyle = pal.primary; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.2); ctx.bezierCurveTo(-r * 0.9, -r * 0.6 + sway, -r * 1.5, r * 0.2 - sway, -r * 2.6, -r * 0.1 + sway * 1.3); ctx.stroke();
  ctx.strokeStyle = pal.secondary; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.2); ctx.bezierCurveTo(-r * 0.9, -r * 0.6 + sway, -r * 1.5, r * 0.2 - sway, -r * 2.6, -r * 0.1 + sway * 1.3); ctx.stroke();
  // ember sparks trailing behind
  const sparks = 6 + (cast > 0 ? 4 : 0);
  for (let i = 0; i < sparks; i++) {
    const f = (t * 0.7 + i / sparks) % 1;
    ctx.globalAlpha = a0 * (1 - f);
    ctx.fillStyle = i % 2 ? '#ffd27a' : pal.glow;
    const sx = -r * (0.8 + f * 2.6);
    const sy = Math.sin(t * 3 + i * 2.1) * r * 0.6 * (0.4 + f) + sway * f * 0.5;
    ctx.beginPath(); ctx.arc(sx, sy, 1.1 + (1 - f) * 1.5, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = a0;
  // quiver on back
  ctx.save();
  ctx.translate(-r * 0.45, -r * 0.55); ctx.rotate(-0.5);
  ctx.fillStyle = '#5a3418';
  ctx.fillRect(-r * 0.7, -r * 0.22, r * 1.1, r * 0.44);
  ctx.strokeStyle = pal.secondary; ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let k = 0; k < 3; k++) { ctx.moveTo(-r * 0.7, (k - 1) * r * 0.12); ctx.lineTo(-r * 0.98, (k - 1) * r * 0.17); }
  ctx.stroke();
  ctx.restore();
  // coat
  ctx.fillStyle = bodyGradient(ctx, r, pal);
  ctx.beginPath(); ctx.ellipse(0, 0, r * 0.72, r * 0.98, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#5a3418'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.8); ctx.lineTo(r * 0.5, r * 0.7); ctx.stroke();
  // bow: string draws back and releases during the attack
  const pull = atk > 0 ? clamp((atk - 0.3) / 0.7, 0, 1) : 0.12;
  const bx = r * 1.7;
  const tipX = bx - r * 0.55 - pull * r * 0.22;
  const nockX = tipX - pull * r * 0.55;
  ctx.strokeStyle = pal.primary; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(r * 0.15, -r * 0.6); ctx.lineTo(bx, -r * 0.02); ctx.moveTo(r * 0.15, r * 0.6); ctx.lineTo(nockX, 0); ctx.stroke();
  const bowPath = () => {
    ctx.beginPath();
    ctx.moveTo(tipX + r * 0.25, -r * 1.65); ctx.lineTo(tipX, -r * 1.4);
    ctx.quadraticCurveTo(bx + r * 0.65, 0, tipX, r * 1.4);
    ctx.lineTo(tipX + r * 0.25, r * 1.65);
  };
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#7a4a24'; ctx.lineWidth = 3.6; bowPath(); ctx.stroke();
  ctx.strokeStyle = pal.glow; ctx.lineWidth = 1.1; bowPath(); ctx.stroke();
  ctx.strokeStyle = '#ffe9c8'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(tipX, -r * 1.4); ctx.lineTo(nockX, 0); ctx.lineTo(tipX, r * 1.4); ctx.stroke();
  if (pull > 0.04) {
    ctx.strokeStyle = '#f4e6c8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(nockX, 0); ctx.lineTo(bx + r * 1.0, 0); ctx.stroke();
    ctx.fillStyle = '#ffd27a'; ctx.shadowColor = pal.glow; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.moveTo(bx + r * 1.0, -r * 0.14); ctx.lineTo(bx + r * 1.4, 0); ctx.lineTo(bx + r * 1.0, r * 0.14); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = pal.primary; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(nockX + 1, 0); ctx.lineTo(nockX + r * 0.3, -r * 0.14); ctx.moveTo(nockX + 1, 0); ctx.lineTo(nockX + r * 0.3, r * 0.14); ctx.stroke();
  }
  // release flash
  if (atk > 0 && atk < 0.45) {
    const k = 1 - atk / 0.45;
    ctx.globalAlpha = a0 * k * 0.8;
    ctx.fillStyle = pal.glow;
    ctx.beginPath(); ctx.arc(bx + r * 0.5, 0, r * (0.3 + k * 0.4), 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffe9c8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx + r * 0.6, 0); ctx.lineTo(bx + r * 2.0, 0); ctx.stroke();
    ctx.globalAlpha = a0;
  }
  // hands
  ctx.fillStyle = pal.secondary;
  ctx.beginPath(); ctx.arc(bx, 0, 2.8, 0, TAU); ctx.arc(nockX, 0, 2.8, 0, TAU); ctx.fill();
  // wide-brim hat with feather, band and glowing goggles
  ctx.fillStyle = pal.dark;
  ctx.beginPath(); ctx.arc(r * 0.05, 0, r * 0.84, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1a0a04'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = pal.primary;
  ctx.beginPath(); ctx.arc(r * 0.05, 0, r * 0.44, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.glow; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(r * 0.05, 0, r * 0.44, 0, TAU); ctx.stroke();
  ctx.strokeStyle = pal.secondary; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.4); ctx.quadraticCurveTo(-r * 0.5, -r * 0.7, -r * 0.85, -r * 0.45); ctx.stroke();
  ctx.fillStyle = u.team === 1 ? '#ff8aa0' : '#ffe08a';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 7;
  ctx.beginPath(); ctx.arc(r * 0.8, -r * 0.24, 3, 0, TAU); ctx.arc(r * 0.8, r * 0.24, 3, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0;
  if (cast > 0) { ctx.strokeStyle = `rgba(255,170,100,${cast})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 6 + (1 - cast) * 16, 0, TAU); ctx.stroke(); }
}

const ZEPHYRA_ORBS = ['#9fe6ff', '#fff6a0', '#ff8a3a'];

function drawZephyra(ctx, u, r, pal, atk, cast, t) {
  const a0 = ctx.globalAlpha;
  const wind = t * 3 + u.anim * 2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // wind-lifted hem petals
  for (let i = 0; i < 9; i++) {
    const len = r * (0.55 + 0.2 * Math.sin(wind + i * 1.3));
    ctx.save();
    ctx.rotate(Math.PI + (i - 4) * 0.4);
    ctx.fillStyle = i % 2 ? pal.dark : pal.primary;
    ctx.beginPath();
    ctx.moveTo(r * 0.55, -r * 0.3);
    ctx.quadraticCurveTo(r * 1.0 + len * 0.6, -r * 0.32, r * 0.9 + len * 1.5, Math.sin(wind + i) * r * 0.12);
    ctx.quadraticCurveTo(r * 1.0 + len * 0.6, r * 0.32, r * 0.55, r * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // robe body + sash
  ctx.fillStyle = bodyGradient(ctx, r, pal);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = pal.secondary; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.7); ctx.lineTo(r * 0.5, r * 0.6); ctx.stroke();
  // staff (left side) with ring, crystal and crackling lightning
  const sy = -r * 1.05;
  const hx = r * 2.15;
  ctx.strokeStyle = '#9fb8d8'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-r * 0.6, sy); ctx.lineTo(hx - r * 0.3, sy); ctx.stroke();
  ctx.strokeStyle = pal.primary; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(r * 0.1, -r * 0.6); ctx.lineTo(r * 0.6, sy); ctx.stroke();
  ctx.strokeStyle = pal.secondary; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(hx, sy, r * 0.34, 0, TAU); ctx.stroke();
  const flare = 1 + atk * 0.7 + cast * 0.4;
  ctx.fillStyle = '#fff6a0'; ctx.shadowColor = '#fff27a'; ctx.shadowBlur = 8 + atk * 8;
  ctx.beginPath(); ctx.moveTo(hx - r * 0.2 * flare, sy); ctx.lineTo(hx, sy - r * 0.26 * flare); ctx.lineTo(hx + r * 0.2 * flare, sy); ctx.lineTo(hx, sy + r * 0.26 * flare); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  const seed = Math.floor(t * 14);
  const bolts = 2 + (atk > 0 ? 2 : 0) + (cast > 0 ? 2 : 0);
  ctx.strokeStyle = '#fff6a0'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let k = 0; k < bolts; k++) {
    const a = Math.sin(seed * 2.4 + k * 3.1) * 3.1 + k * 1.3;
    const ca = Math.cos(a), sa = Math.sin(a);
    const len = r * (0.7 + atk * 0.5);
    ctx.moveTo(hx + ca * r * 0.34, sy + sa * r * 0.34);
    for (let j = 1; j <= 3; j++) {
      const jit = Math.sin(seed * 7.3 + j * 5.1 + k * 2) * r * 0.13;
      ctx.lineTo(hx + ca * (r * 0.34 + len * j / 3) - sa * jit, sy + sa * (r * 0.34 + len * j / 3) + ca * jit);
    }
  }
  ctx.stroke();
  // open casting hand (right side)
  ctx.strokeStyle = pal.primary; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(r * 0.1, r * 0.6); ctx.lineTo(r * 1.1, r * 0.8); ctx.stroke();
  ctx.fillStyle = pal.glow; ctx.globalAlpha = a0 * (0.6 + cast * 0.4);
  ctx.beginPath(); ctx.arc(r * 1.2, r * 0.82, r * 0.2 * (1 + cast + atk * 0.5), 0, TAU); ctx.fill();
  ctx.globalAlpha = a0;
  ctx.fillStyle = '#ffe3d0';
  ctx.beginPath(); ctx.arc(r * 1.1, r * 0.8, 2.8, 0, TAU); ctx.fill();
  // streaming hair
  ctx.strokeStyle = '#eef6ff'; ctx.lineWidth = 2.6;
  for (let k = 0; k < 4; k++) {
    const y0 = (k - 1.5) * r * 0.14;
    ctx.beginPath();
    ctx.moveTo(r * 0.1, y0);
    ctx.bezierCurveTo(-r * 0.8, y0 * 2 + Math.sin(wind + k) * r * 0.4, -r * 1.5, y0 * 3 + Math.sin(wind + k + 1) * r * 0.6, -r * 2.3, y0 * 3 + Math.sin(wind + k + 2) * r * 0.5);
    ctx.stroke();
  }
  // headdress feathers, head, circlet, eyes
  ctx.fillStyle = pal.secondary; ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.2;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(r * 0.35, s * r * 0.3);
    ctx.quadraticCurveTo(-r * 0.1, s * r * 1.1, -r * 0.9, s * r * 0.95);
    ctx.quadraticCurveTo(-r * 0.3, s * r * 0.5, 0, s * r * 0.35);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffe3d0';
  ctx.beginPath(); ctx.arc(r * 0.3, 0, r * 0.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.glow; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(r * 0.3, 0, r * 0.4, -1.3, 1.3); ctx.stroke();
  ctx.fillStyle = u.team === 1 ? '#ff90a8' : '#fff27a';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 5;
  ctx.beginPath(); ctx.arc(r * 0.58, -r * 0.14, 1.9, 0, TAU); ctx.arc(r * 0.58, r * 0.14, 1.9, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0;
  // three orbiting elemental orbs: frost, lightning, flame
  const spin = t * (1.5 + cast * 4.5 + atk * 2);
  const R = r * 1.55 + atk * r * 0.45 + cast * r * 0.2;
  for (let i = 0; i < 3; i++) {
    const ang = spin + i * TAU / 3;
    const ox = Math.cos(ang) * R, oy = Math.sin(ang) * R;
    const sz = r * 0.26 * (1 + atk * 0.6 + cast * 0.2) * (1 + 0.18 * Math.sin(ang));
    const col = ZEPHYRA_ORBS[i];
    ctx.globalAlpha = a0 * 0.35;
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, R, ang - 0.7, ang); ctx.stroke();
    ctx.globalAlpha = a0 * (0.25 + atk * 0.35 + cast * 0.15);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(ox, oy, sz * 2.1, 0, TAU); ctx.fill();
    ctx.globalAlpha = a0;
    ctx.beginPath();
    if (i === 0) {
      for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + t * 2; const px = ox + Math.cos(a) * sz * 1.15, py = oy + Math.sin(a) * sz * 1.15; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
    } else if (i === 1) {
      for (let k = 0; k < 8; k++) { const a = k * TAU / 8 + t * 6; const rr = k % 2 ? sz * 0.5 : sz * 1.5; const px = ox + Math.cos(a) * rr, py = oy + Math.sin(a) * rr; if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ox, oy, sz * 0.4, 0, TAU); ctx.fill();
    } else {
      ctx.arc(ox, oy, sz, 0, TAU); ctx.fill();
      const fl = 1.7 + 0.5 * Math.sin(t * 17);
      ctx.fillStyle = '#ffd27a';
      ctx.beginPath(); ctx.moveTo(ox + Math.cos(ang) * sz * fl, oy + Math.sin(ang) * sz * fl); ctx.lineTo(ox - Math.sin(ang) * sz * 0.7, oy + Math.cos(ang) * sz * 0.7); ctx.lineTo(ox + Math.sin(ang) * sz * 0.7, oy - Math.cos(ang) * sz * 0.7); ctx.closePath(); ctx.fill();
    }
  }
  if (cast > 0) { ctx.strokeStyle = `rgba(170,230,255,${cast})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 6 + (1 - cast) * 16, 0, TAU); ctx.stroke(); }
}

function drawIlyra(ctx, u, r, pal, atk, cast, t) {
  const a0 = ctx.globalAlpha;
  const wave = t * 3 + u.anim * 2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // wave-like layered train
  const layers = [{ len: 2.8, col: pal.dark, al: 1 }, { len: 2.25, col: pal.primary, al: 0.55 }, { len: 1.7, col: pal.primary, al: 1 }];
  for (let li = 0; li < layers.length; li++) {
    const { len, col, al } = layers[li];
    const n = 6, w = r * (0.9 - li * 0.1);
    const px = [], py = [];
    for (let j = 0; j <= n; j++) {
      py.push(-w + 2 * w * j / n);
      px.push(-r * len * (0.55 + 0.45 * Math.sin(Math.PI * j / n)) + Math.sin(wave + j * 1.3 + li * 1.7) * r * 0.14);
    }
    ctx.globalAlpha = a0 * al;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(0, -w); ctx.lineTo(px[0], py[0]);
    for (let j = 0; j < n; j++) ctx.quadraticCurveTo((px[j] + px[j + 1]) / 2 - r * 0.22, (py[j] + py[j + 1]) / 2, px[j + 1], py[j + 1]);
    ctx.lineTo(0, w); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = a0 * 0.5;
    ctx.strokeStyle = pal.secondary; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(px[0], py[0]);
    for (let j = 0; j < n; j++) ctx.quadraticCurveTo((px[j] + px[j + 1]) / 2 - r * 0.22, (py[j] + py[j + 1]) / 2, px[j + 1], py[j + 1]);
    ctx.stroke();
  }
  ctx.globalAlpha = a0;
  // gown
  ctx.fillStyle = bodyGradient(ctx, r, pal);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, TAU); ctx.fill();
  ctx.strokeStyle = pal.dark; ctx.lineWidth = 2; ctx.stroke();
  // shell fans on the shoulders
  for (const s of [-1, 1]) {
    const st = s > 0 ? 0 : Math.PI;
    ctx.save(); ctx.translate(r * 0.05, s * r * 0.85);
    ctx.fillStyle = pal.secondary; ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.42, st, st + Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = pal.primary; ctx.beginPath();
    for (let k = 1; k < 4; k++) { const a = st + Math.PI * k / 4; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42); }
    ctx.stroke();
    ctx.restore();
  }
  // harp
  const hx = r * 1.4;
  const sb = hx - r * 0.2;
  const act = Math.max(atk, cast);
  if (act > 0) {
    ctx.globalAlpha = a0 * act * 0.4; ctx.fillStyle = pal.glow;
    ctx.beginPath(); ctx.arc(hx + r * 0.2, 0, r * 0.95, 0, TAU); ctx.fill();
    ctx.globalAlpha = a0;
  }
  ctx.strokeStyle = pal.primary; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(r * 0.1, -r * 0.6); ctx.lineTo(sb, -r * 0.45); ctx.moveTo(r * 0.1, r * 0.6); ctx.lineTo(sb, r * 0.45); ctx.stroke();
  const neckX = (y) => sb + r * 0.75 * (1 - (y / (r * 0.85)) * (y / (r * 0.85)));
  ctx.strokeStyle = '#f2cf7a'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let k = 0; k <= 8; k++) { const y = -r * 0.85 + k * r * 0.2125; if (k) ctx.lineTo(neckX(y), y); else ctx.moveTo(neckX(y), y); }
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(sb, -r * 0.85); ctx.lineTo(sb, r * 0.85); ctx.stroke();
  ctx.strokeStyle = '#fff4d0'; ctx.lineWidth = 1;
  ctx.beginPath();
  const amp = act * 1.6;
  for (let k = 0; k < 7; k++) {
    const y = -r * 0.68 + k * r * 0.227;
    const vy = Math.sin(t * 45 + k * 1.7) * amp;
    ctx.moveTo(sb, y); ctx.lineTo(neckX(y), y + vy);
  }
  ctx.stroke();
  ctx.fillStyle = '#fdfdff';
  ctx.beginPath(); ctx.arc(sb, -r * 0.85, 2.4, 0, TAU); ctx.arc(sb, r * 0.85, 2.4, 0, TAU); ctx.fill();
  // ripple rings
  if (act > 0) {
    const big = cast > atk;
    const p = 1 - act;
    ctx.strokeStyle = pal.glow; ctx.lineWidth = 2.4;
    for (let k = 0; k < (big ? 3 : 2); k++) {
      const q = p - k * 0.2;
      if (q < 0) continue;
      ctx.globalAlpha = a0 * (1 - q) * 0.85;
      ctx.beginPath();
      if (big) ctx.arc(0, 0, r + q * r * 2.4, 0, TAU);
      else ctx.arc(hx, 0, r * 0.4 + q * r * 2.2, -1.5, 1.5);
      ctx.stroke();
    }
    ctx.globalAlpha = a0;
  }
  // head: hair, face, pearl crown
  ctx.fillStyle = pal.dark;
  ctx.beginPath(); ctx.ellipse(-r * 0.05, 0, r * 0.55, r * 0.52, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe3d6';
  ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#f2cf7a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.46, -1.2, 1.2); ctx.stroke();
  ctx.fillStyle = '#fdfdff';
  for (let k = 0; k < 5; k++) {
    const a = -1.0 + k * 0.5;
    ctx.beginPath(); ctx.arc(r * 0.15 + Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46, k === 2 ? 2.8 : 2.1, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = u.team === 1 ? '#ff90a8' : '#2aa8b8';
  ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.14, 1.6, 0, TAU); ctx.arc(r * 0.45, r * 0.14, 1.6, 0, TAU); ctx.fill();
  // slowly orbiting water droplets
  for (let i = 0; i < 4; i++) {
    const ang = t * 0.55 + i * TAU / 4;
    const R = r * 1.75 + Math.sin(t * 1.8 + i * 2) * r * 0.12;
    const sz = r * 0.17;
    ctx.save();
    ctx.translate(Math.cos(ang) * R, Math.sin(ang) * R); ctx.rotate(ang);
    ctx.globalAlpha = a0 * 0.88;
    ctx.fillStyle = '#aef2ff';
    ctx.beginPath(); ctx.arc(0, 0, sz, 0.95, TAU - 0.95); ctx.lineTo(sz * 2, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-sz * 0.2, -sz * 0.3, sz * 0.28, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = a0;
  if (cast > 0) { ctx.strokeStyle = `rgba(160,255,240,${cast})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r + 6 + (1 - cast) * 16, 0, TAU); ctx.stroke(); }
}

// edge colour of Dunmar's plates by tempered-plate stacks (0..5): dull iron -> orange-white
const DUNMAR_HEAT = ['#2b2f37', '#6b3b24', '#a4491f', '#e2631f', '#ff9a3c', '#ffe0a8'];
const DUNMAR_PLATE_ANGLES = [2.0, -2.0, 2.6, -2.6, Math.PI];

function drawDunmar(ctx, u, r, pal, atk, cast, t) {
  const a0 = ctx.globalAlpha;
  const T = clamp(Math.floor(u.temper || 0), 0, 5);
  const heatCol = DUNMAR_HEAT[T];
  const iron = '#59606c', ironDark = '#2b2f37', ironLight = '#8b94a3', rivet = '#c4ccd8';
  const pulse = 0.65 + 0.35 * Math.sin(t * 3.2) + cast * 0.6 + atk * 0.3;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // smoke and embers from the back vents
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const f = (t * 0.45 + i * 0.25 + (s > 0 ? 0.12 : 0)) % 1;
      ctx.globalAlpha = a0 * 0.4 * (1 - f);
      ctx.fillStyle = '#7b8290';
      ctx.beginPath(); ctx.arc(-r * (0.8 + f * 2.0), s * r * 0.5 + Math.sin(t * 2 + i + s) * r * 0.2 * f, r * (0.12 + 0.26 * f), 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const f = (t * 0.9 + i / 3 + (s > 0 ? 0.3 : 0)) % 1;
      ctx.globalAlpha = a0 * (1 - f);
      ctx.fillStyle = i % 2 ? '#ffd27a' : '#ff8a3a';
      ctx.beginPath(); ctx.arc(-r * (0.8 + f * 1.4), s * r * 0.5 + Math.sin(t * 5 + i * 2 + s) * r * 0.25 * f, 1.4, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = a0;
  // tempered spikes + armour plates (more with more stacks)
  for (let i = 0; i < T; i++) {
    const a = DUNMAR_PLATE_ANGLES[i];
    ctx.save(); ctx.rotate(a);
    const sl = r * (0.22 + 0.05 * T);
    ctx.fillStyle = ironLight; ctx.strokeStyle = heatCol; ctx.lineWidth = 2;
    if (T >= 3) { ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 4 + T * 2; }
    ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.2); ctx.lineTo(r + sl, 0); ctx.lineTo(r * 0.8, r * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = heatCol;
    ctx.beginPath(); ctx.moveTo(r * 1.0 + sl * 0.45, -r * 0.07); ctx.lineTo(r + sl, 0); ctx.lineTo(r * 1.0 + sl * 0.45, r * 0.07); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // body
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, ironLight); g.addColorStop(0.5, iron); g.addColorStop(1, ironDark);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.98, 0, TAU); ctx.fill();
  if (T >= 3) { ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 4 + T * 2; }
  ctx.strokeStyle = heatCol; ctx.lineWidth = 3; ctx.stroke();
  ctx.shadowBlur = 0;
  // extra tempered plates riveted over the body
  for (let i = 0; i < T; i++) {
    const a = DUNMAR_PLATE_ANGLES[i];
    ctx.strokeStyle = '#7a828f'; ctx.lineWidth = r * 0.16;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.8, a - 0.25, a + 0.25); ctx.stroke();
    ctx.strokeStyle = heatCol; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.9, a - 0.27, a + 0.27); ctx.stroke();
  }
  // back vents
  for (const s of [-1, 1]) {
    ctx.fillStyle = ironDark;
    ctx.beginPath(); ctx.arc(-r * 0.7, s * r * 0.5, r * 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = `rgba(255,${120 + (60 * pulse) | 0},40,0.85)`;
    ctx.beginPath(); ctx.arc(-r * 0.7, s * r * 0.5, r * 0.11, 0, TAU); ctx.fill();
  }
  // glowing furnace grate on the chest
  ctx.fillStyle = `rgba(255,${110 + Math.min(120, 70 * pulse) | 0},40,1)`;
  ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 6 + 5 * pulse + T;
  ctx.fillRect(r * 0.15, -r * 0.4, r * 0.58, r * 0.8);
  ctx.shadowBlur = 0;
  ctx.fillStyle = ironDark;
  for (let k = 0; k < 4; k++) ctx.fillRect(r * 0.15 + (k + 0.5) * r * 0.116 - 1, -r * 0.4, 2.4, r * 0.8);
  ctx.strokeStyle = ironDark; ctx.lineWidth = 2.5;
  ctx.strokeRect(r * 0.15, -r * 0.4, r * 0.58, r * 0.8);
  // pauldrons
  for (const s of [-1, 1]) {
    ctx.fillStyle = pal.primary;
    ctx.beginPath(); ctx.arc(0, s * r * 0.98, r * 0.5, 0, TAU); ctx.fill();
    if (T >= 3) { ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 4 + T * 2; }
    ctx.strokeStyle = heatCol; ctx.lineWidth = 3; ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = ironDark; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, s * r * 0.98, r * 0.32, 0, TAU); ctx.stroke();
    ctx.fillStyle = rivet;
    for (let k = 0; k < 5; k++) { const a = k * TAU / 5; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.4, s * r * 0.98 + Math.sin(a) * r * 0.4, 1.6, 0, TAU); ctx.fill(); }
  }
  // helm with glowing visor slit
  ctx.fillStyle = iron;
  ctx.beginPath(); ctx.arc(-r * 0.1, 0, r * 0.36, 0, TAU); ctx.fill();
  ctx.strokeStyle = ironDark; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = u.team === 1 ? '#ff90a8' : '#ffb060';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 6;
  ctx.fillRect(r * 0.12, -r * 0.2, 3, r * 0.4);
  ctx.shadowBlur = 0;
  // off-hand iron fist
  ctx.fillStyle = iron; ctx.strokeStyle = heatCol; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(r * 0.95, -r * 0.95, r * 0.3, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = `rgba(255,150,60,${0.4 + 0.1 * T})`;
  ctx.beginPath(); ctx.arc(r * 1.12, -r * 0.95, r * 0.12, 0, TAU); ctx.fill();
  // forgehammer
  const L = r * 1.9;
  const p = 1 - atk;
  const ang = atk > 0 ? lerp(-1.5, 0.95, easeOutCubic(Math.min(1, p / 0.65))) : -0.15;
  ctx.save();
  ctx.translate(r * 0.5, r * 1.0);
  if (atk > 0 && p > 0.05 && p < 0.75) {
    ctx.globalAlpha = a0 * 0.3;
    ctx.strokeStyle = '#ffd9b0'; ctx.lineWidth = r * 0.5;
    ctx.beginPath(); ctx.arc(0, 0, L + r * 0.1, ang - 0.9, ang); ctx.stroke();
    ctx.globalAlpha = a0;
  }
  ctx.rotate(ang);
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-r * 0.4, 0); ctx.lineTo(L, 0); ctx.stroke();
  ctx.strokeStyle = ironDark; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(L * 0.35, 0); ctx.lineTo(L * 0.35 + 3, 0); ctx.moveTo(L * 0.7, 0); ctx.lineTo(L * 0.7 + 3, 0); ctx.stroke();
  const peak = atk > 0 && p > 0.45 ? (p - 0.45) / 0.55 : 0;
  ctx.fillStyle = iron; ctx.strokeStyle = heatCol; ctx.lineWidth = 2.5;
  if (peak > 0 || T >= 3) { ctx.shadowColor = '#ff8a2a'; ctx.shadowBlur = 6 + peak * 8; }
  ctx.beginPath(); ctx.rect(L - r * 0.35, -r * 0.52, r * 0.8, r * 1.04); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = ironDark;
  ctx.fillRect(L - r * 0.35, -r * 0.14, r * 0.8, r * 0.28);
  ctx.fillStyle = `rgba(255,${150 + (80 * peak) | 0},60,${Math.min(1, 0.3 + 0.1 * T + peak * 0.7)})`;
  ctx.fillRect(L + r * 0.2, -r * 0.5, r * 0.22, r * 1.0);
  ctx.fillStyle = rivet;
  for (const yy of [-0.36, 0.36]) { ctx.beginPath(); ctx.arc(L - r * 0.2, yy * r, 1.6, 0, TAU); ctx.fill(); }
  if (peak > 0) {
    ctx.fillStyle = '#ffd27a';
    for (let k = 0; k < 7; k++) {
      ctx.globalAlpha = a0 * (1 - peak * 0.6);
      const sx = L + r * 0.45 + peak * r * (0.6 + 0.3 * Math.sin(k * 3));
      const sy = (k - 3) * r * 0.2 * (0.5 + peak);
      ctx.fillRect(sx, sy, 2.6 * (1 - peak * 0.5), 2.6 * (1 - peak * 0.5));
    }
    ctx.globalAlpha = a0;
  }
  ctx.restore();
  ctx.strokeStyle = iron; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(r * 0.1, r * 0.98); ctx.lineTo(r * 0.5, r * 1.0); ctx.stroke();
  ctx.fillStyle = ironLight;
  ctx.beginPath(); ctx.arc(r * 0.5, r * 1.0, r * 0.2, 0, TAU); ctx.fill();
  if (cast > 0) { ctx.strokeStyle = `rgba(255,170,90,${cast})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r + 6 + (1 - cast) * 18, 0, TAU); ctx.stroke(); }
}

/** Health bar, shield bar, name and status pips (drawn unrotated in world space). */
export function drawUnitHud(ctx, u, zoom, viewerTeam) {
  if (!u.alive) return;
  const s = Math.max(1, 0.8 / zoom);
  const w = 54 * s;
  const h = 6 * s;
  const x = u.x - w / 2;
  const y = u.y - u.radius - 22 * s;
  let alpha = 1;
  if (hasStatus(u, 'stealth')) alpha = u.team === viewerTeam ? 0.5 : 0.08;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(8,6,20,0.8)';
  ctx.fillRect(x - 1.5, y - 1.5, w + 3, h + 3);
  const ratio = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = u.team === 1 ? '#ff4f6d' : u.isPlayer ? '#59f0a0' : '#4fb8ff';
  ctx.fillRect(x, y, w * ratio, h);
  const shield = u.shields.reduce((a, b) => a + b.amount, 0);
  if (shield > 0) {
    ctx.fillStyle = 'rgba(235,250,255,0.9)';
    ctx.fillRect(x, y - 2.5 * s, Math.min(w, (shield / u.maxHp) * w), 2.5 * s);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let hp = 250; hp < u.maxHp; hp += 250) ctx.fillRect(x + (hp / u.maxHp) * w, y, 1, h);

  if (!u.isPlayer) {
    ctx.font = `600 ${11 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = u.team === 1 ? '#ffb3c0' : '#c9ecff';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
    ctx.strokeText(u.name, u.x, y - 4 * s);
    ctx.fillText(u.name, u.x, y - 4 * s);
  } else {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(u.x, y - 3 * s); ctx.lineTo(u.x - 5 * s, y - 11 * s); ctx.lineTo(u.x + 5 * s, y - 11 * s); ctx.closePath(); ctx.fill();
  }
  // status pips
  const pips = [];
  if (hasStatus(u, 'stun')) pips.push('#ffe14d');
  if (hasStatus(u, 'root')) pips.push('#6bdc6f');
  if (hasStatus(u, 'slow')) pips.push('#5fb4ff');
  if (hasStatus(u, 'dr')) pips.push('#ffd27a');
  if (hasStatus(u, 'haste')) pips.push('#ffffff');
  if (hasStatus(u, 'burn')) pips.push('#ff7a2e');
  if (hasStatus(u, 'chilled')) pips.push('#9fe6ff');
  if (hasStatus(u, 'shocked')) pips.push('#fff27a');
  if (hasStatus(u, 'veil')) pips.push('#cfd8ff');
  pips.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(x + 4 * s + i * 10 * s, y + h + 7 * s, 3.2 * s, 0, TAU); ctx.fill();
  });
  // tempered-plate stacks: small dull-gold chevrons beside the health bar
  const temper = Math.min(5, Math.floor(u.temper || 0));
  if (temper >= 1) {
    ctx.strokeStyle = '#b8963e'; ctx.lineWidth = 1.6 * s; ctx.lineJoin = 'miter';
    ctx.beginPath();
    for (let i = 0; i < temper; i++) {
      const cx = x + w + 6 * s + i * 5 * s;
      const cy = y + h / 2;
      ctx.moveTo(cx - 2 * s, cy + 1.8 * s); ctx.lineTo(cx, cy - 1.8 * s); ctx.lineTo(cx + 2 * s, cy + 1.8 * s);
    }
    ctx.stroke();
  }
  ctx.restore();
}
