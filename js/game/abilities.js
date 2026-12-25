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
  meleeCone, removeStatus, reviveUnit, spawnProjectile, spawnZone, startChannel, startDash, statusValue,
} from './combat.js';
import { pointBlocked, resolveWorld, insideBounds, lineClear } from './arena.js';
import { clamp, distSq } from '../core/util.js';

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
  let l = Math.hypot(dx, dy);
  if (!(l > 1e-6)) { dx = Math.cos(unit.facing || 0); dy = Math.sin(unit.facing || 0); l = 1; } // zero-length aim: keep facing
  return { dx: dx / l, dy: dy / l, tx: unit.x + (dx / l) * reach, ty: unit.y + (dy / l) * reach };
}

/** Guards against corrupt aim values (NaN / missing / zero-length): falls back to the unit's facing. */
function safeAim(u, aim) {
  if (aim && Number.isFinite(aim.dx) && Number.isFinite(aim.dy) && Number.isFinite(aim.tx) && Number.isFinite(aim.ty)
    && Math.hypot(aim.dx, aim.dy) > 1e-6) return aim;
  const dx = Math.cos(u.facing || 0);
  const dy = Math.sin(u.facing || 0);
  return { dx, dy, tx: u.x + dx * 300, ty: u.y + dy * 300 };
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

/** Nearest visible enemy inside a forgiving cone around the aim direction. */
function pickEnemyInCone(match, u, aim, range) {
  let best = null;
  let bestScore = -Infinity;
  for (const e of match.units) {
    if (!e.alive || e.team === u.team || !isTargetable(e)) continue;
    const dx = e.x - u.x;
    const dy = e.y - u.y;
    const d = Math.hypot(dx, dy);
    if (d > range + e.radius) continue;
    const dot = d > 1 ? (dx * aim.dx + dy * aim.dy) / d : 1;
    if (dot < 0.8 && d > 140) continue;
    if (!lineClear(match.arena, u.x, u.y, e.x, e.y, 4)) continue;
    const score = dot * 300 - d;
    if (score > bestScore) { bestScore = score; best = e; }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/* Basic attacks                                                        */
/* ------------------------------------------------------------------ */

export function basicAttack(match, u, aim) {
  if (!canAct(u) || u.cd.basic > 0) return false;
  aim = safeAim(u, aim);
  const b = u.champ.basic;
  u.facing = Math.atan2(aim.dy, aim.dx);
  u.cd.basic = b.cooldown;
  u.atkAnim = 0.22;
  u.lastAttackAt = match.time;

  const empower = statusValue(u, 'empower');
  const damage = b.damage * (1 + empower);

  if (b.type === 'melee') {
    const hits = meleeCone(match, u, aim.dx, aim.dy, { damage, range: b.range, arc: b.arc });
    if (hits > 0 && empower > 0) removeStatus(u, 'empower');
    match.emit('basic', { unit: u, dx: aim.dx, dy: aim.dy, melee: true, hits });
  } else {
    spawnProjectile(match, u, {
      dx: aim.dx, dy: aim.dy, speed: b.speed, range: b.range, radius: b.radius,
      damage, color: u.champ.palette.glow, style: b.style || 'thorn', kind: 'basic',
      effects: b.effects, healAlly: b.healAlly,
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
      addShield(match, u, a, a === u ? 170 : 120, 4);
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
      dx: aim.dx, dy: aim.dy, speed: 700, range: 560, radius: 16, damage: 95, pierce: true,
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

  /* ---------------- Sorrel ---------------- */
  sorrel_pierce(match, u, aim) {
    spawnProjectile(match, u, {
      dx: aim.dx, dy: aim.dy, speed: 1250, range: 780, radius: 12, damage: 120, pierce: true,
      color: '#ffb070', style: 'arrow', kind: 'ability',
      effects: { burn: { time: 2.5, dps: 12 } },
    });
  },

  sorrel_trap(match, u, aim) {
    const p = clampedPoint(u, aim, 380);
    spawnZone(match, {
      team: u.team, src: u, x: p.x, y: p.y, r: 90, delay: 0.5, duration: 8, tick: 0.5,
      trap: { damage: 80, root: 1.5, status: [{ type: 'burn', time: 3, value: 14 }] },
      color: '#ff9b47', style: 'trap',
    });
  },

  sorrel_dash(match, u, aim) {
    const x0 = u.x;
    const y0 = u.y;
    startDash(u, aim.dx, aim.dy, 260, 0.18);
    addStatus(u, 'haste', 1.5, 0.25, u);
    for (const k of [0, 0.5]) {
      spawnZone(match, {
        team: u.team, src: u, x: x0 + aim.dx * 260 * k, y: y0 + aim.dy * 260 * k, r: 62, duration: 3, tick: 0.5,
        enemy: { dps: 34, burn: 8 }, color: '#ff7a2e', style: 'flame',
      });
    }
    match.emit('ring', { x: x0, y: y0, r: 70, color: '#ff9b47' });
  },

  sorrel_salvo(match, u, aim) {
    const p = clampedPoint(u, aim, 600);
    spawnZone(match, {
      team: u.team, src: u, x: p.x, y: p.y, r: 230, delay: 0.9, duration: 2.5, tick: 0.5,
      burst: { damage: 90, status: [{ type: 'slow', time: 2.5, value: 0.3 }] },
      enemy: { dps: 80, burn: 14, slow: 0.3 }, color: '#ff8a4c', style: 'salvo',
    });
  },

  /* ---------------- Zephyra ---------------- */
  zephyra_frost(match, u, aim) {
    const p = clampedPoint(u, aim, 440);
    spawnZone(match, {
      team: u.team, src: u, x: p.x, y: p.y, r: 120, delay: 0.45, duration: 0.7,
      burst: { damage: 55, status: [{ type: 'slow', time: 2.5, value: 0.45 }, { type: 'chilled', time: 4, value: 1 }] },
      color: '#9fe6ff', style: 'lattice',
    });
  },

  zephyra_chain(match, u, aim) {
    const first = pickEnemyInCone(match, u, aim, 520);
    if (!first) return false;
    const hits = [first];
    while (hits.length < 3) {
      const last = hits[hits.length - 1];
      let next = null;
      let nd = 280 * 280;
      for (const e of match.units) {
        if (!e.alive || e.team === u.team || hits.includes(e) || !isTargetable(e)) continue;
        const d = distSq(last.x, last.y, e.x, e.y);
        if (d < nd) { nd = d; next = e; }
      }
      if (!next) break;
      hits.push(next);
    }
    const pts = [{ x: u.x, y: u.y }];
    for (const e of hits) {
      pts.push({ x: e.x, y: e.y });
      let dmg = 70;
      if (hasStatus(e, 'chilled')) { dmg *= 1.5; removeStatus(e, 'chilled'); }
      dealDamage(match, u, e, dmg, { kind: 'ability' });
      if (e.alive) addStatus(e, 'shocked', 4, 1, u);
      match.emit('hit', { x: e.x, y: e.y, color: '#fff27a', big: true });
    }
    match.emit('bolt', { pts, color: '#f4f0a0' });
  },

  zephyra_flame(match, u, aim) {
    const p = clampedPoint(u, aim, 380);
    spawnZone(match, {
      team: u.team, src: u, x: p.x, y: p.y, r: 110, delay: 0.4, duration: 0.6,
      burst: { damage: 80, bonusVs: { status: 'shocked', mult: 1.5, consume: true }, status: [{ type: 'burn', time: 3, value: 14 }] },
      color: '#ff9b47', style: 'flame',
    });
  },

  zephyra_tempest(match, u, aim) {
    const p = clampedPoint(u, aim, 460);
    spawnZone(match, {
      team: u.team, src: u, x: p.x, y: p.y, r: 250, delay: 0.5, duration: 5, tick: 0.4,
      burst: { damage: 50, stun: 0.7 }, enemy: { dps: 65, slow: 0.35 }, color: '#8fdcff', style: 'storm',
    });
  },

  /* ---------------- Ilyra ---------------- */
  ilyra_mend(match, u, aim) {
    let best = u;
    let bestD = Infinity;
    for (const a of match.units) {
      if (!a.alive || a.team !== u.team) continue;
      if (Math.hypot(a.x - u.x, a.y - u.y) > 480 + a.radius) continue;
      const d = Math.hypot(a.x - aim.tx, a.y - aim.ty);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (bestD > 240) best = u; // nobody near the aim point: sing for yourself
    heal(match, u, best, 70);
    addStatus(best, 'hot', 4, 30, u);
    match.emit('bolt', { pts: [{ x: u.x, y: u.y }, { x: best.x, y: best.y }], color: '#8ff5ea' });
    match.emit('ring', { x: best.x, y: best.y, r: 80, color: '#8ff5ea' });
  },

  ilyra_riptide(match, u, aim) {
    spawnProjectile(match, u, {
      dx: aim.dx, dy: aim.dy, speed: 820, range: 520, radius: 16, damage: 50,
      color: '#8ff5ea', style: 'wave', kind: 'ability',
      effects: { pull: true, slow: { time: 1.5, value: 0.4 } },
    });
  },

  ilyra_wave(match, u) {
    for (const a of alliesNear(match, u, 260)) {
      addShield(match, u, a, 130, 4);
      addStatus(a, 'haste', 2, 0.2, u);
    }
    areaDamage(match, u, u.x, u.y, 260, { knock: 100, slow: 0.35, slowTime: 1.5 });
    match.emit('ring', { x: u.x, y: u.y, r: 260, color: '#8ff5ea', burst: true });
  },

  ilyra_choir(match, u) {
    let fallen = null;
    for (const a of match.units) {
      if (a.alive || a.team !== u.team || a === u) continue;
      if (!fallen || a.respawnTimer < fallen.respawnTimer) fallen = a;
    }
    if (fallen) {
      const ang = u.facing + Math.PI * 0.5;
      reviveUnit(match, fallen, u.x + Math.cos(ang) * 60, u.y + Math.sin(ang) * 60, 0.5);
      u.stats.revives += 1;
      match.emit('announce', { text: `${fallen.isPlayer ? 'You were' : `${fallen.name} was`} revived by the Choir!`, tone: u.team === 0 ? 'good' : 'bad' });
    }
    spawnZone(match, {
      team: u.team, src: u, x: u.x, y: u.y, r: 340, duration: 5.5, tick: 0.5,
      ally: { hps: 55 }, enemy: { slow: 0.4 }, color: '#8ff5ea', style: 'choir', follow: u,
    });
    match.emit('ring', { x: u.x, y: u.y, r: 340, color: '#bffcf4', burst: true });
  },

  /* ---------------- Dunmar ---------------- */
  dunmar_slam(match, u) {
    areaDamage(match, u, u.x, u.y, 190, { damage: 75, stun: 0.6, slow: 0.35, slowTime: 2 });
    match.emit('ring', { x: u.x, y: u.y, r: 190, color: '#ffad6b', burst: true });
    match.emit('quake', { x: u.x, y: u.y, power: 0.3 });
  },

  dunmar_chain(match, u, aim) {
    spawnProjectile(match, u, {
      dx: aim.dx, dy: aim.dy, speed: 1050, range: 470, radius: 14, damage: 45,
      color: '#ffad6b', style: 'chain', kind: 'ability',
      effects: { pull: true, stun: 0.45 },
    });
  },

  dunmar_bulwark(match, u) {
    addStatus(u, 'dr', 4, 0.35, u);
    addStatus(u, 'haste', 4, 0.15, u);
    addShield(match, u, u, 150, 4);
    match.emit('ring', { x: u.x, y: u.y, r: 110, color: '#ffad6b', follow: u });
  },

  dunmar_descent(match, u, aim) {
    const p = clampedPoint(u, aim, 460);
    const dx = p.x - u.x;
    const dy = p.y - u.y;
    const dist = Math.hypot(dx, dy);
    const dur = clamp(dist / 700, 0.3, 0.65);
    addStatus(u, 'invuln', dur + 0.05, 1, u);
    startDash(u, dx || Math.cos(u.facing), dy || Math.sin(u.facing), dist, dur, {
      ghost: true,
      onEnd: (m, self) => {
        areaDamage(m, self, self.x, self.y, 230, { damage: 150, stun: 1.1, knock: 60 });
        m.emit('ring', { x: self.x, y: self.y, r: 230, color: '#ffad6b', burst: true });
        m.emit('quake', { x: self.x, y: self.y, power: 0.7 });
      },
    });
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
  aim = safeAim(u, aim);
  const def = u.champ.abilities[slot];
  const impl = IMPLS[def.id];
  if (!impl) throw new Error(`Ability not implemented: ${def.id}`);

  u.facing = Math.atan2(aim.dy, aim.dx);
  if (impl(match, u, aim) === false) return false;

  u.cd[slot] = def.cooldown;
  u.castAnim = 0.35;
  u.lastAttackAt = match.time;
  u.stats.abilitiesCast += 1;
  if (slot === 'ult') u.stats.ultimatesCast += 1;
  match.emit('cast', { unit: u, slot, def, aim });
  return true;
}

export function hasImplementation(abilityId) {
  return typeof IMPLS[abilityId] === 'function';
}

export { hasStatus, dealDamage };
