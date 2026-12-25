/**
 * Ability and basic-attack behaviour. Data (names, cooldowns, descriptions)
 * lives in data/champions.js; this module maps each ability `id` to code.
 *
 * `aim` is { dx, dy, tx, ty }: a unit direction plus a world target point.
 * Player input and AI both go through castAbility()/basicAttack(), so they
 * obey exactly the same cooldown and crowd-control rules.
 */

import { ABILITY_SLOTS } from '../data/champions.js';
import {
  addShield, addStatus, areaDamage, canAct, cleanse, dealDamage, heal, hasStatus, isTargetable,
  meleeCone, removeStatus, spawnProjectile, spawnZone, startChannel, startDash, statusValue,
} from './combat.js';
import { pointBlocked, resolveWorld, insideBounds } from './arena.js';
import { distSq } from '../core/util.js';

/** Builds an aim object from a unit and a world point. */
export function aimAt(unit, tx, ty) {
  const dx = tx - unit.x;
  const dy = ty - unit.y;
  const l = Math.hypot(dx, dy);
  if (l < 1e-3) return { dx: Math.cos(unit.facing), dy: Math.sin(unit.facing), tx, ty };
  return { dx: dx / l, dy: dy / l, tx, ty };
}

/** Builds an aim object from a unit and a direction. */
export function aimDir(unit, dx, dy, reach = 300) {
  const l = Math.hypot(dx, dy) || 1;
  return { dx: dx / l, dy: dy / l, tx: unit.x + (dx / l) * reach, ty: unit.y + (dy / l) * reach };
}

function clampedPoint(u, aim, range) {
  const dx = aim.tx - u.x;
  const dy = aim.ty - u.y;
  const d = Math.hypot(dx, dy);
  if (d <= range) return { x: aim.tx, y: aim.ty };
  return { x: u.x + (dx / d) * range, y: u.y + (dy / d) * range };
}

const alliesNear = (match, u, r) =>
  match.units.filter((a) => a.alive && a.team === u.team && distSq(u.x, u.y, a.x, a.y) <= (r + a.radius) ** 2);

/* ------------------------------------------------------------------ */
/* Basic attacks                                                        */
/* ------------------------------------------------------------------ */

export function basicAttack(match, u, aim) {
  if (!canAct(u) || u.cd.basic > 0) return false;
  const b = u.champ.basic;
  u.facing = Math.atan2(aim.dy, aim.dx);
  u.cd.basic = b.cooldown;
  u.atkAnim = 0.22;

  const empower = statusValue(u, 'empower');
  const damage = b.damage * (1 + empower);

  if (b.type === 'melee') {
    const hits = meleeCone(match, u, aim.dx, aim.dy, { damage, range: b.range, arc: b.arc });
    if (hits > 0 && empower > 0) removeStatus(u, 'empower');
    match.emit('basic', { unit: u, dx: aim.dx, dy: aim.dy, melee: true, hits });
  } else {
    spawnProjectile(match, u, {
      dx: aim.dx, dy: aim.dy, speed: b.speed, range: b.range, radius: b.radius,
      damage, color: u.champ.palette.glow, style: 'thorn', kind: 'basic',
    });
    match.emit('basic', { unit: u, dx: aim.dx, dy: aim.dy, melee: false, hits: 0 });
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Ability implementations (return false to abort without cooldown)     */
/* ------------------------------------------------------------------ */

const IMPLS = {
  /* ---------------- Auren ---------------- */
  auren_aegis(match, u) {
    for (const a of alliesNear(match, u, 230)) {
      addShield(match, u, a, a === u ? 200 : 140, 4);
    }
    match.emit('ring', { x: u.x, y: u.y, r: 230, color: '#ffd978', follow: u });
  },

  auren_bash(match, u, aim) {
    startDash(u, aim.dx, aim.dy, 230, 0.2, { damage: 65, stun: 0.9 });
    match.emit('ring', { x: u.x, y: u.y, r: 60, color: '#ffd978' });
  },

  auren_pulse(match, u) {
    areaDamage(match, u, u.x, u.y, 175, { damage: 70, knock: 130, slow: 0.35, slowTime: 2 });
    match.emit('ring', { x: u.x, y: u.y, r: 175, color: '#ffb347', burst: true });
  },

  auren_bastion(match, u) {
    cleanse(u);
    addStatus(u, 'dr', 6, 0.5, u);
    addShield(match, u, u, 200, 6);
    for (const a of alliesNear(match, u, 320)) {
      if (a === u) continue;
      cleanse(a);
      addStatus(a, 'dr', 5, 0.25, u);
      addShield(match, u, a, 120, 5);
    }
    spawnZone(match, {
      team: u.team, src: u, x: u.x, y: u.y, r: 220, duration: 6, tick: 0.5,
      enemy: { dps: 45 }, color: '#ffd978', style: 'aura', follow: u,
    });
    match.emit('ring', { x: u.x, y: u.y, r: 320, color: '#ffe9a8', burst: true });
  },

  /* ---------------- Nyriel ---------------- */
  nyriel_crescent(match, u, aim) {
    spawnProjectile(match, u, {
      dx: aim.dx, dy: aim.dy, speed: 700, range: 560, radius: 16, damage: 85, pierce: true,
      color: '#c9b6ff', style: 'crescent', kind: 'ability',
      effects: { slow: { time: 1.6, value: 0.35 } },
    });
  },

  nyriel_step(match, u, aim) {
    const from = { x: u.x, y: u.y };
    let reach = 0;
    // Walk forward in small steps so the blink stops at pillars / arena edge.
    for (let d = 10; d <= 300; d += 10) {
      const x = u.x + aim.dx * d;
      const y = u.y + aim.dy * d;
      if (!insideBounds(match.arena, x, y, u.radius) || pointBlocked(match.arena, x, y, u.radius)) break;
      reach = d;
    }
    u.x += aim.dx * reach;
    u.y += aim.dy * reach;
    resolveWorld(match.arena, u, u.radius);
    addStatus(u, 'empower', 4, 0.6, u);
    match.emit('blink', { from, to: { x: u.x, y: u.y }, color: '#b9a2ff' });
  },

  nyriel_veil(match, u) {
    addStatus(u, 'stealth', 2.5, 1, u);
    addStatus(u, 'haste', 2.5, 0.3, u);
    match.emit('ring', { x: u.x, y: u.y, r: 90, color: '#9b7dff' });
  },

  nyriel_eclipse(match, u, aim) {
    let best = null;
    let bestD = Infinity;
    for (const e of match.units) {
      if (!e.alive || e.team === u.team || !isTargetable(e)) continue;
      const dUnit = Math.hypot(e.x - u.x, e.y - u.y);
      if (dUnit > 560) continue;
      const dAim = Math.hypot(e.x - aim.tx, e.y - aim.ty);
      if (dAim < bestD) { bestD = dAim; best = e; }
    }
    if (!best) return false;
    const from = { x: u.x, y: u.y };
    const dx = u.x - best.x;
    const dy = u.y - best.y;
    const l = Math.hypot(dx, dy) || 1;
    u.x = best.x + (dx / l) * (u.radius + best.radius + 6);
    u.y = best.y + (dy / l) * (u.radius + best.radius + 6);
    resolveWorld(match.arena, u, u.radius);
    startChannel(match, u, { duration: 1.2, interval: 0.2, radius: 130, damage: 58, color: '#d9ccff' });
    match.emit('blink', { from, to: { x: u.x, y: u.y }, color: '#e7ddff' });
  },

  /* ---------------- Thorne ---------------- */
  thorne_roots(match, u, aim) {
    const p = clampedPoint(u, aim, 480);
    spawnZone(match, {
      team: u.team, src: u, x: p.x, y: p.y, r: 115, delay: 0.65, duration: 0.7,
      burst: { damage: 45, root: 1.6 }, color: '#7be08e', style: 'roots',
    });
  },

  thorne_mend(match, u) {
    for (const a of alliesNear(match, u, 250)) {
      heal(match, u, a, 80);
      addStatus(a, 'hot', 4, 18, u);
    }
    match.emit('ring', { x: u.x, y: u.y, r: 250, color: '#8cf2a0', follow: u });
  },

  thorne_briar(match, u, aim) {
    const p = clampedPoint(u, aim, 420);
    spawnZone(match, {
      team: u.team, src: u, x: p.x, y: p.y, r: 150, duration: 5, tick: 0.5,
      enemy: { dps: 22, slow: 0.45 }, color: '#4fae5f', style: 'briar',
    });
  },

  thorne_grove(match, u) {
    areaDamage(match, u, u.x, u.y, 300, { root: 1.0 });
    spawnZone(match, {
      team: u.team, src: u, x: u.x, y: u.y, r: 300, duration: 6, tick: 0.5,
      enemy: { dps: 30, slow: 0.4 }, ally: { hps: 45 }, color: '#8cf2a0', style: 'grove',
    });
    match.emit('ring', { x: u.x, y: u.y, r: 300, color: '#b6ffc0', burst: true });
  },
};

/* ------------------------------------------------------------------ */
/* Public API                                                           */
/* ------------------------------------------------------------------ */

export function abilityReady(u, slot) {
  return u.alive && canAct(u) && u.cd[slot] <= 0;
}

/** Attempts to cast; returns true if the ability fired. */
export function castAbility(match, u, slot, aim) {
  if (!ABILITY_SLOTS.includes(slot)) return false;
  if (!abilityReady(u, slot)) return false;
  const def = u.champ.abilities[slot];
  const impl = IMPLS[def.id];
  if (!impl) throw new Error(`Ability not implemented: ${def.id}`);

  u.facing = Math.atan2(aim.dy, aim.dx);
  if (impl(match, u, aim) === false) return false;

  u.cd[slot] = def.cooldown;
  u.castAnim = 0.35;
  u.stats.abilitiesCast += 1;
  if (slot === 'ult') u.stats.ultimatesCast += 1;
  match.emit('cast', { unit: u, slot, def, aim });
  return true;
}

export function hasImplementation(abilityId) {
  return typeof IMPLS[abilityId] === 'function';
}

export { hasStatus, dealDamage };
