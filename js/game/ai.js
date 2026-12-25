/**
 * AI controllers for non-player champions.
 *
 * Each AI unit has a tactical ROLE:
 *   objective  – lives in the Relic circle, fights whoever contests it.
 *   aggressive – hunts champions (the player first), but rushes the Relic
 *                when the opposing team is close to winning.
 *   defensive  – holds the near edge of the circle, intercepts intruders,
 *                and steps in to capture when the circle is quiet.
 *
 * AI produces the same "intent" object a human does ({mx,my,aim,basic,casts})
 * and is applied by Match#applyIntent, so it obeys identical rules.
 * Decisions are re-evaluated every `diff.react` seconds (reaction time);
 * steering, obstacle avoidance and basic attacks run every frame.
 */

import { TAU, clamp, createRng, distSq, normalize } from '../core/util.js';
import { aimAt, abilityReady } from './abilities.js';
import { hasStatus, isTargetable } from './combat.js';

export function createAI(role, diff, rng = createRng(1)) {
  return {
    role,
    diff,
    rng,
    thinkT: rng.range(0, 0.3),
    target: null,
    targetSince: 0,
    retreating: false,
    mode: 'hold',
    goal: null,
    strafe: rng.chance(0.5) ? 1 : -1,
    strafeT: rng.range(0.8, 2),
    jitter: 0,
    queue: [],
    slotAngle: rng.range(0, TAU),
    lastPos: null,
    stuckT: 0,
    unstick: 0,
    unstickDir: null,
    lastSeen: 0,
    desiredRange: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Spatial helpers                                                      */
/* ------------------------------------------------------------------ */

/** True when the straight line a->b is not blocked by a pillar. */
export function lineClear(arena, ax, ay, bx, by, pad = 0) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  for (const o of arena.obstacles) {
    let t = ((o.x - ax) * dx + (o.y - ay) * dy) / l2;
    t = clamp(t, 0, 1);
    const cx = ax + dx * t;
    const cy = ay + dy * t;
    if (distSq(cx, cy, o.x, o.y) < (o.r + pad) ** 2) return false;
  }
  return true;
}

const isVisible = (u, e) => !hasStatus(e, 'stealth') || distSq(u.x, u.y, e.x, e.y) < 170 * 170;

function enemiesOf(match, u) {
  return match.units.filter((e) => e.alive && e.team !== u.team && isTargetable(e) && isVisible(u, e));
}

/* ------------------------------------------------------------------ */
/* Main entry                                                           */
/* ------------------------------------------------------------------ */

export function updateAI(match, u, dt) {
  const ai = u.ai;
  if (match.time - ai.lastSeen > 0.5) resetAfterRespawn(ai); // was dead / first frame
  ai.lastSeen = match.time;

  ai.thinkT -= dt;
  if (ai.thinkT <= 0) {
    think(match, u, ai);
    ai.thinkT = ai.diff.react * ai.rng.range(0.75, 1.25);
  }
  ai.strafeT -= dt;
  if (ai.strafeT <= 0) {
    ai.strafe = -ai.strafe;
    ai.strafeT = ai.rng.range(0.9, 2.2);
  }
  return buildIntent(match, u, ai, dt);
}

function resetAfterRespawn(ai) {
  ai.target = null;
  ai.retreating = false;
  ai.queue = [];
  ai.goal = null;
  ai.lastPos = null;
  ai.thinkT = 0;
}

/* ------------------------------------------------------------------ */
/* Decision making                                                      */
/* ------------------------------------------------------------------ */

const AGGRO_RANGE = { objective: 520, aggressive: 760, defensive: 480 };
const RETREAT_HP = { objective: 0.3, aggressive: 0.22, defensive: 0.35 };

function think(match, u, ai) {
  const relic = match.relic;
  const opp = 1 - u.team;
  const enemies = enemiesOf(match, u);
  const hpPct = u.hp / u.maxHp;
  const ownBase = match.arena.spawns[u.team][0];
  const enemyDrain = relic.progress[opp];
  const desperate = enemyDrain > 60; // opponents are close to winning
  const inZone = (p) => distSq(p.x, p.y, relic.x, relic.y) <= (relic.radius + 20) ** 2;

  /* ---- health awareness ---- */
  const retreatAt = RETREAT_HP[ai.role] * (desperate ? 0.5 : 1);
  if (!ai.retreating && hpPct < retreatAt) ai.retreating = true;
  const nearOwnWard = distSq(u.x, u.y, ownBase.x, ownBase.y) < 140 * 140;
  if (ai.retreating && (hpPct > 0.72 || (nearOwnWard && hpPct > 0.55))) ai.retreating = false;

  /* ---- target selection ---- */
  const aggro = AGGRO_RANGE[ai.role] + (desperate ? 150 : 0);
  let best = null;
  let bestScore = -Infinity;
  for (const e of enemies) {
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    const dRelic = Math.hypot(e.x - relic.x, e.y - relic.y);
    const guardsRelic = ai.role !== 'aggressive';
    if (d > aggro && !(guardsRelic && dRelic < relic.radius + 120)) continue;
    let score = -d + (1 - e.hp / e.maxHp) * 260;
    if (inZone(e)) score += 220; // intruders in the circle are the priority
    if (e.isPlayer) score += ai.role === 'aggressive' ? 220 : 90;
    if (ai.target === e) score += 120; // stickiness
    if (score > bestScore) { bestScore = score; best = e; }
  }
  if (best !== ai.target) ai.targetSince = match.time;
  ai.target = best;
  ai.jitter = ai.rng.range(-1, 1) * ai.diff.aimError;

  /* ---- goal for this decision ---- */
  const champ = u.champ;
  const ranged = champ.basic.type === 'ranged';
  const t = ai.target;
  const slotOffset = {
    x: Math.cos(ai.slotAngle) * 70,
    y: Math.sin(ai.slotAngle) * 70,
  };
  ai.desiredRange = ranged ? champ.basic.range * 0.72 : champ.basic.range * 0.6;

  if (ai.retreating) {
    ai.mode = 'retreat';
    ai.goal = { x: ownBase.x, y: ownBase.y };
  } else if (ai.role === 'objective') {
    const fightNear = t && Math.hypot(t.x - relic.x, t.y - relic.y) < relic.radius + 150;
    if (fightNear) {
      ai.mode = 'fight';
      ai.goal = engageGoal(u, t, ai, ranged, relic, relic.radius + 110);
    } else {
      ai.mode = 'capture';
      ai.goal = { x: relic.x + slotOffset.x, y: relic.y + slotOffset.y };
    }
  } else if (ai.role === 'aggressive') {
    if (desperate && !t) {
      ai.mode = 'capture';
      ai.goal = { x: relic.x + slotOffset.x, y: relic.y + slotOffset.y };
    } else if (t) {
      ai.mode = 'fight';
      ai.goal = engageGoal(u, t, ai, ranged, null, 0);
    } else {
      // Hunt the player (or the nearest hostile) before settling at the circle.
      const hunted = match.units.find((e) => e.alive && e.team !== u.team && e.isPlayer && isVisible(u, e));
      if (hunted && Math.hypot(hunted.x - u.x, hunted.y - u.y) < 1300) {
        ai.mode = 'hunt';
        ai.goal = { x: hunted.x, y: hunted.y };
      } else {
        ai.mode = 'patrol';
        const side = u.team === 0 ? -1 : 1;
        ai.goal = { x: relic.x + side * (relic.radius + 60), y: relic.y + (ai.slotAngle > Math.PI ? 90 : -90) };
      }
    }
  } else {
    // defensive: hold the near edge of the circle, intercept intruders
    const side = u.team === 0 ? -1 : 1;
    const anchor = { x: relic.x + side * (relic.radius * 0.7), y: relic.y + Math.sin(ai.slotAngle) * 60 };
    const intruders = enemies.filter(inZone).length;
    const nearAnchor = t && Math.hypot(t.x - relic.x, t.y - relic.y) < relic.radius + 260;
    if (t && (nearAnchor || intruders > 0)) {
      ai.mode = 'fight';
      ai.goal = engageGoal(u, t, ai, ranged, relic, relic.radius + 230);
    } else {
      const circleQuiet = enemies.every((e) => Math.hypot(e.x - relic.x, e.y - relic.y) > 520);
      ai.mode = circleQuiet && relic.progress[u.team] < 100 ? 'capture' : 'guard';
      ai.goal = ai.mode === 'capture' ? { x: relic.x + slotOffset.x * 0.6, y: relic.y + slotOffset.y * 0.6 } : anchor;
    }
  }

  /* ---- ability use ---- */
  ai.queue = [];
  if (u.channel || u.dash) return;
  const ctx = buildContext(match, u, ai, enemies, hpPct);
  const logic = ABILITY_AI[u.champId];
  if (logic) {
    const cast = logic(ctx);
    if (cast && ai.rng.chance(ai.diff.abilityRate)) ai.queue.push(cast);
  }
}

/**
 * Where to stand when fighting `t`: melee closes in with a slight strafe,
 * ranged keeps its preferred distance. `leash` clamps the position near the relic.
 */
function engageGoal(u, t, ai, ranged, relic, leashRadius) {
  const dx = t.x - u.x;
  const dy = t.y - u.y;
  const d = Math.hypot(dx, dy) || 1;
  const n = { x: dx / d, y: dy / d };
  let gx;
  let gy;
  if (ranged) {
    if (d < ai.desiredRange * 0.75) { gx = u.x - n.x * 120; gy = u.y - n.y * 120; } // kite away
    else if (d > ai.desiredRange * 1.1) { gx = t.x - n.x * ai.desiredRange; gy = t.y - n.y * ai.desiredRange; }
    else { gx = u.x - n.y * ai.strafe * 90; gy = u.y + n.x * ai.strafe * 90; }
  } else if (d > u.champ.basic.range * 1.4) {
    gx = t.x; gy = t.y;
  } else {
    gx = t.x - n.y * ai.strafe * 40; gy = t.y + n.x * ai.strafe * 40;
  }
  if (relic) {
    const rx = gx - relic.x;
    const ry = gy - relic.y;
    const rd = Math.hypot(rx, ry);
    if (rd > leashRadius) { gx = relic.x + (rx / rd) * leashRadius; gy = relic.y + (ry / rd) * leashRadius; }
  }
  return { x: gx, y: gy };
}

function buildContext(match, u, ai, enemies, hpPct) {
  const within = (list, r, from = u) => list.filter((e) => distSq(from.x, from.y, e.x, e.y) <= (r + e.radius) ** 2);
  const allies = match.units.filter((a) => a.alive && a.team === u.team);
  const t = ai.target;
  return {
    match, u, ai, enemies, allies, hpPct, t,
    d: t ? Math.hypot(t.x - u.x, t.y - u.y) : Infinity,
    retreating: ai.retreating,
    ready: (slot) => abilityReady(u, slot),
    enemiesWithin: (r) => within(enemies, r),
    alliesWithin: (r) => within(allies, r),
    los: (e) => lineClear(match.arena, u.x, u.y, e.x, e.y, 6),
    at: (x, y) => ({ slot: null, aim: aimAt(u, x, y) }),
  };
}

const cast = (slot, aim) => ({ slot, aim });

/** Champion-specific rules for when to cast. Return {slot, aim} or null. */
const ABILITY_AI = {
  auren(c) {
    const { u, t } = c;
    if (c.ready('ult') && (c.enemiesWithin(320).length >= 2 || (c.hpPct < 0.45 && c.enemiesWithin(320).length >= 1))) return cast('ult', aimAt(u, u.x, u.y));
    if (c.ready('a3') && c.enemiesWithin(170).length >= 1 && (c.enemiesWithin(170).length >= 2 || c.hpPct < 0.6 || c.d < 120)) return cast('a3', aimAt(u, u.x + Math.cos(u.facing), u.y + Math.sin(u.facing)));
    if (c.ready('a2') && t && c.d > 90 && c.d < 220 && !c.retreating && c.los(t)) return cast('a2', aimAt(u, t.x, t.y));
    if (c.ready('a1') && c.enemiesWithin(450).length >= 1 && (c.hpPct < 0.9 || c.alliesWithin(230).length > 1)) return cast('a1', aimAt(u, u.x + 1, u.y));
    return null;
  },

  nyriel(c) {
    const { u, t, ai } = c;
    if (c.retreating) {
      const near = c.enemiesWithin(320)[0];
      if (near && c.ready('a2')) return cast('a2', aimAt(u, u.x - (near.x - u.x), u.y - (near.y - u.y)));
      if (c.ready('a3')) return cast('a3', aimAt(u, u.x + 1, u.y));
      return null;
    }
    if (c.ready('ult') && t && c.d < 540 && c.hpPct > 0.3 && (t.hp / t.maxHp < 0.7 || c.enemiesWithin(220).length >= 2)) return cast('ult', aimAt(u, t.x, t.y));
    if (c.ready('a1') && t && c.d > 140 && c.d < 520 && c.los(t)) return cast('a1', aimAt(u, t.x, t.y));
    if (c.ready('a2') && t && c.d > 220 && c.d < 420 && c.los(t) && ai.mode !== 'guard') return cast('a2', aimAt(u, t.x, t.y));
    if (c.ready('a3') && t && c.d > 260 && c.d < 520 && c.hpPct > 0.5) return cast('a3', aimAt(u, u.x + 1, u.y));
    return null;
  },

  thorne(c) {
    const { u, t } = c;
    const hurt = c.alliesWithin(250).filter((a) => a.hp / a.maxHp < 0.65);
    const predict = (e) => {
      const lead = e.moving ? 0.45 : 0;
      return { x: e.x + Math.cos(e.facing) * e.speed * lead, y: e.y + Math.sin(e.facing) * e.speed * lead };
    };
    if (c.ready('ult') && (c.enemiesWithin(280).length >= 2 || (hurt.length >= 2 && c.enemiesWithin(400).length >= 1))) return cast('ult', aimAt(u, u.x + 1, u.y));
    if (c.ready('a2') && hurt.length >= 1) return cast('a2', aimAt(u, u.x + 1, u.y));
    if (c.ready('a1') && t && c.d > 100 && c.d < 470 && c.los(t)) { const p = predict(t); return cast('a1', aimAt(u, p.x, p.y)); }
    if (c.ready('a3')) {
      const e = t || c.enemiesWithin(420)[0];
      if (e && Math.hypot(e.x - u.x, e.y - u.y) < 420) return cast('a3', aimAt(u, e.x, e.y));
    }
    return null;
  },
};

/* ------------------------------------------------------------------ */
/* Per-frame intent                                                     */
/* ------------------------------------------------------------------ */

function buildIntent(match, u, ai, dt) {
  const intent = { mx: 0, my: 0, face: null, aim: null, basic: false, casts: null };
  const t = ai.target && ai.target.alive && isTargetable(ai.target) ? ai.target : null;

  /* steering */
  if (ai.goal) {
    const dir = steer(match, u, ai, ai.goal, dt);
    const gd = Math.hypot(ai.goal.x - u.x, ai.goal.y - u.y);
    const arrive = ai.mode === 'capture' || ai.mode === 'guard' ? 26 : 14;
    if (gd > arrive) {
      const speedScale = gd < 60 ? gd / 60 : 1;
      intent.mx = dir.x * speedScale;
      intent.my = dir.y * speedScale;
    }
  }

  /* facing + basic attacks */
  if (t) {
    const d = Math.hypot(t.x - u.x, t.y - u.y);
    const b = u.champ.basic;
    const a = Math.atan2(t.y - u.y, t.x - u.x) + ai.jitter;
    const aim = { dx: Math.cos(a), dy: Math.sin(a), tx: t.x, ty: t.y };
    intent.face = { x: aim.dx, y: aim.dy };
    const inRange = b.type === 'melee' ? d <= b.range + t.radius : d <= b.range - 20;
    if (inRange && (b.type === 'melee' || lineClear(match.arena, u.x, u.y, t.x, t.y, 4))) {
      intent.basic = true;
      intent.aim = aim;
    }
  }

  /* queued ability (decided in think) */
  if (ai.queue.length) {
    intent.casts = ai.queue.splice(0, 1).map((c) => ({ slot: c.slot, aim: c.aim }));
    if (!intent.aim) intent.aim = intent.casts[0].aim;
  }
  return intent;
}

/** Steering: head for the goal, swerve around pillars, unstick when wedged. */
function steer(match, u, ai, goal, dt) {
  // stuck detection
  if (ai.lastPos === null) ai.lastPos = { x: u.x, y: u.y, t: match.time };
  if (match.time - ai.lastPos.t > 0.6) {
    const moved = Math.hypot(u.x - ai.lastPos.x, u.y - ai.lastPos.y);
    const wantsMove = Math.hypot(goal.x - u.x, goal.y - u.y) > 40;
    if (wantsMove && moved < 10 && !hasStatus(u, 'root') && !hasStatus(u, 'stun')) {
      ai.unstick = 0.7;
      const a = ai.rng.range(0, TAU);
      ai.unstickDir = { x: Math.cos(a), y: Math.sin(a) };
    }
    ai.lastPos = { x: u.x, y: u.y, t: match.time };
  }
  if (ai.unstick > 0) {
    ai.unstick -= dt;
    return ai.unstickDir;
  }

  let dir = normalize(goal.x - u.x, goal.y - u.y);
  const look = 120;
  for (const o of match.arena.obstacles) {
    const ox = o.x - u.x;
    const oy = o.y - u.y;
    const od = Math.hypot(ox, oy);
    const gap = od - o.r - u.radius;
    if (gap > look) continue;
    const ahead = (dir.x * ox + dir.y * oy) / (od || 1);
    if (ahead < 0.25) continue;
    const px = -dir.y;
    const py = dir.x;
    const side = px * ox + py * oy >= 0 ? -1 : 1; // steer away from the pillar's side
    const w = (1 - Math.max(0, gap) / look) * 2.2 * ahead;
    dir = normalize(dir.x + px * side * w, dir.y + py * side * w);
  }
  return dir;
}
