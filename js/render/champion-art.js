/**
 * Procedural champion silhouettes (Canvas 2D). Each champion is drawn from
 * simple shapes so no image assets are required. The unit faces +x in local
 * space; the caller rotates the context by `unit.facing`.
 */

import { TAU, mixColor } from '../core/util.js';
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
  ctx.beginPath(); ctx.arc(0, 0, r + 5, 0, TAU); ctx.stroke();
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

  if (u.champId === 'auren') drawAuren(ctx, u, r, pal, atk, cast, t);
  else if (u.champId === 'nyriel') drawNyriel(ctx, u, r, pal, atk, cast, t);
  else drawThorne(ctx, u, r, pal, atk, cast, t);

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
  pips.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(x + 4 * s + i * 10 * s, y + h + 7 * s, 3.2 * s, 0, TAU); ctx.fill();
  });
  ctx.restore();
}
