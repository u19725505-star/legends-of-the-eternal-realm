/**
 * Combat primitives: units, status effects, damage / healing / shields,
 * knockback, dashes, channels, projectiles and ground zones.
 *
 * Everything operates on a `match` object (see match.js) that provides:
 *   match.time, match.units, match.projectiles, match.zones, match.arena,
 *   match.emit(type, data), match.respawnDelay(), match.nextId().
 * No DOM or rendering code lives here, so it can run headless in tests.
 */

import { CHAMPIONS } from '../data/champions.js';
import { clamp, distSq } from '../core/util.js';
import { resolveWorld } from './arena.js';

/* ------------------------------------------------------------------ */
/* Units                                                                */
/* ------------------------------------------------------------------ */

export function createUnit(match, opts) {
  const champ = CHAMPIONS[opts.champId];
  const hpMult = opts.hpMult || 1;
  const maxHp = Math.round(champ.stats.maxHp * hpMult);
  return {
    id: match.nextId(),
    team: opts.team,
    champId: champ.id,
    champ,
    name: opts.name || champ.name,
    isPlayer: !!opts.isPlayer,
    cosmetics: opts.cosmetics || null,
    x: opts.x,
    y: opts.y,
    facing: opts.team === 0 ? 0 : Math.PI,
    radius: champ.stats.radius,
    maxHp,
    hp: maxHp,
    speed: champ.stats.speed,
    regen: champ.stats.regen,
    dmgMult: opts.dmgMult || 1,
    alive: true,
    respawnTimer: 0,
    spawnIndex: opts.spawnIndex || 0,
    cd: { basic: 0, a1: 0, a2: 0, a3: 0, ult: 0 },
    status: [],
    shields: [],
    kb: null,
    dash: null,
    channel: null,
    damagers: {},
    lastDamagedAt: -99,
    temper: 0,
    temperT: 0,
    lastAttackAt: -99,
    atkAnim: 0,
    castAnim: 0,
    hitFlash: 0,
    anim: 0,
    moving: false,
    ai: null,
    stats: { kills: 0, deaths: 0, assists: 0, damage: 0, damageTaken: 0, healing: 0, captureSeconds: 0, contestSeconds: 0, ultimatesCast: 0, abilitiesCast: 0, revives: 0 },
  };
}

/* ------------------------------------------------------------------ */
/* Status effects                                                       */
/* ------------------------------------------------------------------ */

export function addStatus(unit, type, duration, value = 1, src = null) {
  if (!unit.alive) return;
  const ex = unit.status.find((s) => s.type === type);
  if (ex) {
    ex.remaining = Math.max(ex.remaining, duration);
    ex.value = Math.max(ex.value, value);
    if (src) ex.src = src;
  } else {
    unit.status.push({ type, remaining: duration, value, src });
  }
}

export const hasStatus = (u, type) => u.status.some((s) => s.type === type);

export function statusValue(u, type) {
  let v = 0;
  for (const s of u.status) if (s.type === type && s.value > v) v = s.value;
  return v;
}

export function removeStatus(u, type) {
  u.status = u.status.filter((s) => s.type !== type);
}

export const CROWD_CONTROL = ['stun', 'root', 'slow'];

export function cleanse(u) {
  u.status = u.status.filter((s) => !CROWD_CONTROL.includes(s.type));
}

export const isStunned = (u) => hasStatus(u, 'stun');
export const isRooted = (u) => hasStatus(u, 'root');
export const canAct = (u) => u.alive && !isStunned(u) && !u.channel && !u.dash;
export const canMove = (u) => u.alive && !isStunned(u) && !isRooted(u) && !u.channel && !u.dash;
export const isTargetable = (u) => u.alive && !hasStatus(u, 'invuln');
export const isEnemy = (a, b) => a.team !== b.team;

/** Current movement speed after slows and haste. Slow is capped at 60%. */
export function moveSpeed(u) {
  const slow = Math.min(0.6, statusValue(u, 'slow'));
  const haste = statusValue(u, 'haste');
  return u.speed * (1 - slow) * (1 + haste);
}

export function totalShield(u) {
  let t = 0;
  for (const s of u.shields) t += s.amount;
  return t;
}

/* ------------------------------------------------------------------ */
/* Damage, healing and shields                                          */
/* ------------------------------------------------------------------ */

/**
 * Applies damage after damage-reduction and shields.
 * @returns {number} total damage dealt (health + shield absorbed)
 */
/** Dunmar's passive "Tempered Plate": up to 5 stacks of 4% damage reduction, refreshed by each hit taken. */
export const TEMPER_MAX = 5;
export const TEMPER_DR = 0.04;
export const TEMPER_TIME = 5;

export function dealDamage(match, src, target, amount, opts = {}) {
  if (!target.alive || amount <= 0) return 0;
  if (hasStatus(target, 'invuln')) return 0;
  let dmg = amount * (src ? src.dmgMult : 1);
  const temperDr = target.temper ? target.temper * TEMPER_DR : 0;
  const dr = Math.min(0.8, statusValue(target, 'dr') + temperDr);
  dmg *= 1 - dr;
  if (dmg <= 0) return 0;

  let absorbed = 0;
  let remaining = dmg;
  for (const sh of target.shields) {
    if (remaining <= 0) break;
    const take = Math.min(sh.amount, remaining);
    sh.amount -= take;
    remaining -= take;
    absorbed += take;
  }
  target.shields = target.shields.filter((s) => s.amount > 0.5);

  const hpLoss = Math.min(target.hp, remaining);
  target.hp -= hpLoss;
  const dealt = hpLoss + absorbed;

  target.lastDamagedAt = match.time;
  target.hitFlash = 0.12;
  target.stats.damageTaken += dealt;
  if (src) {
    src.stats.damage += dealt;
    target.damagers[src.id] = match.time;
    if (!opts.zone && !opts.keepStealth) removeStatus(src, 'stealth');
  }
  if (target.champ.passive && target.champ.passive.id === 'temper' && !opts.zone && hpLoss > 0) {
    target.temper = Math.min(TEMPER_MAX, target.temper + 1);
    target.temperT = TEMPER_TIME;
  }
  match.emit('damage', { target, src, amount: dealt, absorbed, kind: opts.kind || 'hit' });

  if (target.hp <= 0.001) killUnit(match, target, src);
  return dealt;
}

export function heal(match, src, target, amount) {
  if (!target.alive || amount <= 0) return 0;
  const gained = Math.min(amount, target.maxHp - target.hp);
  if (gained <= 0) return 0;
  target.hp += gained;
  if (src) src.stats.healing += gained;
  match.emit('heal', { target, src, amount: gained });
  return gained;
}

export function addShield(match, src, target, amount, duration) {
  if (!target.alive) return;
  target.shields.push({ amount, remaining: duration });
  if (src) src.stats.healing += amount;
  match.emit('shield', { target, src, amount });
}

export function knockback(unit, dx, dy, distance, duration = 0.22) {
  if (!unit.alive || unit.channel) return;
  const l = Math.hypot(dx, dy) || 1;
  unit.kb = { vx: (dx / l) * (distance / duration), vy: (dy / l) * (distance / duration), t: duration };
}

export function killUnit(match, victim, killer) {
  if (!victim.alive) return;
  victim.alive = false;
  victim.hp = 0;
  victim.status = [];
  victim.shields = [];
  victim.dash = null;
  victim.channel = null;
  victim.kb = null;
  victim.respawnTimer = match.respawnDelay();
  victim.stats.deaths += 1;

  const assisters = [];
  if (killer && killer.team !== victim.team) {
    killer.stats.kills += 1;
    for (const u of match.units) {
      if (u === killer || u.team !== killer.team) continue;
      const t = victim.damagers[u.id];
      if (t !== undefined && match.time - t <= 6) {
        u.stats.assists += 1;
        assisters.push(u);
      }
    }
  }
  victim.damagers = {};
  match.emit('death', { unit: victim, killer, assisters });
}

export function respawnUnit(match, u) {
  const spawn = match.arena.spawns[u.team][u.spawnIndex % 3];
  u.x = spawn.x;
  u.y = spawn.y;
  u.alive = true;
  u.hp = u.maxHp;
  u.status = [];
  u.shields = [];
  u.kb = null;
  u.dash = null;
  u.channel = null;
  for (const k of Object.keys(u.cd)) u.cd[k] *= 0.5;
  addStatus(u, 'invuln', 2);
  u.facing = u.team === 0 ? 0 : Math.PI;
  match.emit('respawn', { unit: u });
}

/**
 * Brings a fallen champion back on the spot (Ilyra's ultimate).
 * Returns false if the unit is already alive.
 */
export function reviveUnit(match, u, x, y, hpFrac = 0.5) {
  if (u.alive) return false;
  u.alive = true;
  u.respawnTimer = 0;
  u.x = x;
  u.y = y;
  u.hp = Math.max(1, u.maxHp * hpFrac);
  u.status = [];
  u.shields = [];
  u.kb = null;
  u.dash = null;
  u.channel = null;
  u.temper = 0;
  resolveWorld(match.arena, u, u.radius);
  addStatus(u, 'invuln', 1.5);
  match.emit('respawn', { unit: u, revived: true });
  return true;
}

/* ------------------------------------------------------------------ */
/* Per-frame unit timers                                                */
/* ------------------------------------------------------------------ */

export function updateUnitTimers(match, u, dt) {
  for (const k of Object.keys(u.cd)) if (u.cd[k] > 0) u.cd[k] = Math.max(0, u.cd[k] - dt);
  u.atkAnim = Math.max(0, u.atkAnim - dt);
  u.castAnim = Math.max(0, u.castAnim - dt);
  u.hitFlash = Math.max(0, u.hitFlash - dt);

  if (u.temperT > 0) {
    u.temperT -= dt;
    if (u.temperT <= 0) u.temper = 0;
  }
  for (const s of u.status) {
    s.remaining -= dt;
    if (s.type === 'hot' && s.remaining > -dt) heal(match, s.src, u, s.value * dt);
    if (s.type === 'burn') {
      // Burn ticks twice a second so the numbers stay readable.
      s.acc = (s.acc || 0) + dt;
      if (s.acc >= 0.5 && u.alive) {
        s.acc -= 0.5;
        dealDamage(match, s.src, u, s.value * 0.5, { zone: true, kind: 'burn' });
      }
    }
  }
  if (!u.alive) return;
  u.status = u.status.filter((s) => s.remaining > 0);
  for (const sh of u.shields) sh.remaining -= dt;
  u.shields = u.shields.filter((s) => s.remaining > 0 && s.amount > 0.5);

  // Out-of-combat regeneration: quick when safe, trickle otherwise.
  const safe = match.time - u.lastDamagedAt > 4;
  if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.regen * (safe ? 1 : 0.25) * dt);
}

/* ------------------------------------------------------------------ */
/* Dashes, knockback and channels                                       */
/* ------------------------------------------------------------------ */

export function startDash(u, dirx, diry, distance, duration, props = {}) {
  const l = Math.hypot(dirx, diry) || 1;
  u.dash = {
    vx: (dirx / l) * (distance / duration),
    vy: (diry / l) * (distance / duration),
    t: duration,
    hit: new Set(),
    ...props,
  };
  u.kb = null;
}

export function updateMotion(match, u, dt) {
  if (u.dash) {
    const d = u.dash;
    u.x += d.vx * dt;
    u.y += d.vy * dt;
    if (d.ghost) { // leaps pass over pillars; only the arena edge stops them
      u.x = clamp(u.x, -(match.arena.halfW - u.radius), match.arena.halfW - u.radius);
      u.y = clamp(u.y, -(match.arena.halfH - u.radius), match.arena.halfH - u.radius);
    } else {
      resolveWorld(match.arena, u, u.radius);
    }
    if (d.damage) {
      for (const e of match.units) {
        if (!e.alive || e.team === u.team || d.hit.has(e.id) || !isTargetable(e)) continue;
        const rr = u.radius + e.radius + 8;
        if (distSq(u.x, u.y, e.x, e.y) <= rr * rr) {
          d.hit.add(e.id);
          dealDamage(match, u, e, d.damage, { kind: 'ability' });
          if (d.stun) addStatus(e, 'stun', d.stun, 1, u);
          knockback(e, d.vx, d.vy, 60, 0.15);
          match.emit('hit', { x: e.x, y: e.y, color: u.champ.palette.glow, big: true });
        }
      }
    }
    d.t -= dt;
    if (d.t <= 0) {
      u.dash = null;
      if (d.ghost) resolveWorld(match.arena, u, u.radius);
      if (d.onEnd) d.onEnd(match, u);
    }
  }
  if (u.kb) {
    u.x += u.kb.vx * dt;
    u.y += u.kb.vy * dt;
    resolveWorld(match.arena, u, u.radius);
    u.kb.t -= dt;
    if (u.kb.t <= 0) u.kb = null;
  }
}

/** A stationary channelled AoE (e.g. Eclipse Barrage). Unit is untouchable while it runs. */
export function startChannel(match, u, props) {
  u.channel = { t: props.duration, tickT: 0.12, interval: props.interval, radius: props.radius, damage: props.damage, ticks: 0, color: props.color };
  addStatus(u, 'invuln', props.duration + 0.05);
  removeStatus(u, 'stealth');
}

export function updateChannel(match, u, dt) {
  const c = u.channel;
  if (!c) return;
  c.t -= dt;
  c.tickT -= dt;
  if (c.tickT <= 0) {
    c.tickT += c.interval;
    c.ticks += 1;
    for (const e of match.units) {
      if (!e.alive || e.team === u.team || !isTargetable(e)) continue;
      if (distSq(u.x, u.y, e.x, e.y) <= (c.radius + e.radius) ** 2) {
        dealDamage(match, u, e, c.damage, { kind: 'ability' });
        match.emit('hit', { x: e.x, y: e.y, color: c.color, big: true });
      }
    }
    match.emit('channelTick', { unit: u, radius: c.radius, color: c.color });
  }
  if (c.t <= 0) u.channel = null;
}

/* ------------------------------------------------------------------ */
/* Basic-attack helpers                                                 */
/* ------------------------------------------------------------------ */

/** Damages every enemy within a cone. Returns the number of enemies hit. */
export function meleeCone(match, src, dx, dy, { damage, range, arc, kind = 'basic' }) {
  const facing = Math.atan2(dy, dx);
  let hits = 0;
  for (const e of match.units) {
    if (!e.alive || e.team === src.team || !isTargetable(e)) continue;
    const ex = e.x - src.x;
    const ey = e.y - src.y;
    const d = Math.hypot(ex, ey);
    if (d > range + e.radius) continue;
    let diff = Math.atan2(ey, ex) - facing;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) > arc / 2 && d > e.radius + src.radius) continue;
    dealDamage(match, src, e, damage, { kind });
    hits += 1;
    match.emit('hit', { x: e.x, y: e.y, color: src.champ.palette.glow });
  }
  return hits;
}

/** Damages (and optionally controls) every enemy within a circle. */
export function areaDamage(match, src, x, y, radius, { damage = 0, stun = 0, root = 0, slow = 0, slowTime = 1.5, knock = 0 } = {}) {
  const hits = [];
  for (const e of match.units) {
    if (!e.alive || e.team === src.team || !isTargetable(e)) continue;
    if (distSq(x, y, e.x, e.y) > (radius + e.radius) ** 2) continue;
    if (damage) dealDamage(match, src, e, damage, { kind: 'ability' });
    if (stun) addStatus(e, 'stun', stun, 1, src);
    if (root) addStatus(e, 'root', root, 1, src);
    if (slow) addStatus(e, 'slow', slowTime, slow, src);
    if (knock) knockback(e, e.x - x || 0.01, e.y - y, knock);
    hits.push(e);
    match.emit('hit', { x: e.x, y: e.y, color: src.champ.palette.glow });
  }
  return hits;
}

/* ------------------------------------------------------------------ */
/* Projectiles                                                          */
/* ------------------------------------------------------------------ */

export function spawnProjectile(match, src, o) {
  const l = Math.hypot(o.dx, o.dy) || 1;
  match.projectiles.push({
    id: match.nextId(),
    team: src.team,
    src,
    x: o.x ?? src.x + (o.dx / l) * (src.radius + 4),
    y: o.y ?? src.y + (o.dy / l) * (src.radius + 4),
    dx: o.dx / l,
    dy: o.dy / l,
    speed: o.speed,
    range: o.range,
    traveled: 0,
    radius: o.radius,
    damage: o.damage,
    pierce: !!o.pierce,
    hit: new Set(),
    color: o.color,
    style: o.style || 'bolt',
    effects: o.effects || {},
    healAlly: o.healAlly || 0,
    kind: o.kind || 'basic',
  });
}

/** Drags `target` next to `src` (grapple / riptide). */
export function pullToward(target, src) {
  const dx = src.x - target.x;
  const dy = src.y - target.y;
  const gap = Math.hypot(dx, dy) - (src.radius + target.radius + 10);
  if (gap > 4) knockback(target, dx, dy, gap, 0.22);
}

export function updateProjectiles(match, dt) {
  const arena = match.arena;
  for (const p of match.projectiles) {
    const step = p.speed * dt;
    p.x += p.dx * step;
    p.y += p.dy * step;
    p.traveled += step;
    let dead = p.traveled >= p.range;

    if (!dead) {
      for (const o of arena.obstacles) {
        if (distSq(p.x, p.y, o.x, o.y) < (o.r + p.radius * 0.5) ** 2) { dead = true; break; }
      }
      if (Math.abs(p.x) > arena.halfW || Math.abs(p.y) > arena.halfH) dead = true;
    }
    if (!dead && p.healAlly) {
      for (const a of match.units) {
        if (!a.alive || a.team !== p.team || a === p.src || a.hp >= a.maxHp - 0.5) continue;
        if (distSq(p.x, p.y, a.x, a.y) > (p.radius + a.radius) ** 2) continue;
        heal(match, p.src, a, p.healAlly);
        match.emit('hit', { x: p.x, y: p.y, color: '#9bffb0' });
        dead = true;
        break;
      }
    }
    if (!dead) {
      for (const e of match.units) {
        if (!e.alive || e.team === p.team || p.hit.has(e.id) || !isTargetable(e)) continue;
        if (distSq(p.x, p.y, e.x, e.y) > (p.radius + e.radius) ** 2) continue;
        p.hit.add(e.id);
        dealDamage(match, p.src, e, p.damage, { kind: p.kind });
        const fx = p.effects;
        if (fx.slow) addStatus(e, 'slow', fx.slow.time, fx.slow.value, p.src);
        if (fx.stun) addStatus(e, 'stun', fx.stun, 1, p.src);
        if (fx.root) addStatus(e, 'root', fx.root, 1, p.src);
        if (fx.burn) addStatus(e, 'burn', fx.burn.time, fx.burn.dps, p.src);
        if (fx.pull && p.src) pullToward(e, p.src);
        match.emit('hit', { x: p.x, y: p.y, color: p.color });
        if (!p.pierce) { dead = true; break; }
      }
    }
    if (dead) {
      p.dead = true;
      match.emit('projectileEnd', { x: p.x, y: p.y, color: p.color });
    }
  }
  match.projectiles = match.projectiles.filter((p) => !p.dead);
}

/* ------------------------------------------------------------------ */
/* Ground zones                                                         */
/* ------------------------------------------------------------------ */

/**
 * @param {object} o
 *  team, src, x, y, r, delay, duration, tick,
 *  burst: {damage, root, stun, slow},
 *  enemy: {dps, slow, root}, ally: {hps, hpPct}, color, style, follow
 */
export function spawnZone(match, o) {
  const z = {
    id: match.nextId(),
    delay: 0,
    duration: 1,
    tick: 0.5,
    tickT: 0,
    age: 0,
    burst: null,
    enemy: null,
    ally: null,
    style: 'generic',
    ...o,
  };
  z.maxDelay = z.delay;
  z.maxDuration = z.duration;
  match.zones.push(z);
  match.emit('zone', { zone: z });
  return z;
}

export function updateZones(match, dt) {
  for (const z of match.zones) {
    z.age += dt;
    if (z.follow) {
      if (!z.follow.alive) { z.duration = 0; } else { z.x = z.follow.x; z.y = z.follow.y; }
    }
    if (z.delay > 0) {
      z.delay -= dt;
      if (z.delay <= 0 && z.burst) applyBurst(match, z, z.burst);
      if (z.delay > 0) continue;
    }
    z.duration -= dt;

    // Traps stay hidden and spring once, on the first enemy that steps inside.
    if (z.trap && z.duration > 0) {
      const victim = match.units.find((e) => e.alive && e.team !== z.team && isTargetable(e) && distSq(z.x, z.y, e.x, e.y) <= (z.r + e.radius) ** 2);
      if (victim) {
        applyBurst(match, z, z.trap);
        z.duration = 0;
        continue;
      }
    }

    z.tickT -= dt;
    const doTick = z.tickT <= 0;
    if (doTick) z.tickT += z.tick;
    if (doTick && z.style === 'storm' && z.duration > 0) {
      // A visible lightning bolt from the storm cell onto a random spot beneath it.
      const a = match.rng.range(0, Math.PI * 2);
      const d = Math.sqrt(match.rng.next()) * z.r;
      const px = z.x + Math.cos(a) * d;
      const py = z.y + Math.sin(a) * d;
      match.emit('bolt', { pts: [{ x: px + 30, y: py - 280 }, { x: px, y: py }], color: '#e6f6ff' });
    }
    if (!z.enemy && !z.ally) continue;
    for (const u of match.units) {
      if (!u.alive) continue;
      const inside = distSq(z.x, z.y, u.x, u.y) <= (z.r + u.radius * 0.5) ** 2;
      if (!inside) continue;
      if (u.team !== z.team) {
        if (!z.enemy || !isTargetable(u)) continue;
        if (z.enemy.slow) addStatus(u, 'slow', 0.25, z.enemy.slow, z.src);
        if (z.enemy.root) addStatus(u, 'root', 0.25, 1, z.src);
        if (z.enemy.burn) addStatus(u, 'burn', 1.5, z.enemy.burn, z.src);
        if (doTick && z.enemy.dps) dealDamage(match, z.src, u, z.enemy.dps * z.tick, { zone: true, kind: 'zone' });
      } else if (z.ally && doTick) {
        if (z.ally.hps) heal(match, z.src, u, z.ally.hps * z.tick);
        if (z.ally.hpPct) heal(match, null, u, u.maxHp * z.ally.hpPct * z.tick);
      }
    }
  }
  match.zones = match.zones.filter((z) => z.duration > 0);
}

/**
 * One-shot area effect of a zone. `b` may contain:
 *   damage, root, stun, knock,
 *   status: [{ type, time, value }]            extra statuses on every victim,
 *   bonusVs: { status, mult, consume }          bonus damage against marked victims.
 * Neutral zones (team -1, src null) hurt everybody, friend and foe.
 */
function applyBurst(match, z, b) {
  const src = z.src;
  for (const e of match.units) {
    if (!e.alive || e.team === z.team || !isTargetable(e)) continue;
    if (distSq(z.x, z.y, e.x, e.y) > (z.r + e.radius) ** 2) continue;
    if (b.damage) {
      let dmg = b.damage;
      if (b.bonusVs && hasStatus(e, b.bonusVs.status)) {
        dmg *= b.bonusVs.mult;
        if (b.bonusVs.consume) removeStatus(e, b.bonusVs.status);
      }
      dealDamage(match, src, e, dmg, { kind: 'ability' });
    }
    if (!e.alive) { match.emit('hit', { x: e.x, y: e.y, color: z.color, big: true }); continue; }
    if (b.root) addStatus(e, 'root', b.root, 1, src);
    if (b.stun) addStatus(e, 'stun', b.stun, 1, src);
    if (b.status) for (const st of b.status) addStatus(e, st.type, st.time, st.value ?? 1, src);
    if (b.knock) knockback(e, e.x - z.x || 0.01, e.y - z.y, b.knock);
    match.emit('hit', { x: e.x, y: e.y, color: z.color, big: true });
  }
  match.emit('burst', { zone: z });
}

/* ------------------------------------------------------------------ */
/* Unit-vs-unit and unit-vs-world collisions                            */
/* ------------------------------------------------------------------ */

export function resolveUnitCollisions(match) {
  const us = match.units;
  for (let i = 0; i < us.length; i++) {
    const a = us[i];
    if (!a.alive || hasStatus(a, 'invuln') && a.channel) continue;
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j];
      if (!b.alive || b.channel) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = (a.radius + b.radius) * 0.9;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2) || 0.01;
      const push = (min - d) * 0.5;
      const nx = d > 0.02 ? dx / d : 1;
      const ny = d > 0.02 ? dy / d : 0;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
  }
  for (const u of us) {
    if (!u.alive || (u.dash && u.dash.ghost)) continue; // airborne leaps ignore pillars until they land
    resolveWorld(match.arena, u, u.radius);
  }
}

export { clamp };
