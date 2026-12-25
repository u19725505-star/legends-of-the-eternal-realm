/**
 * Realm rules: terrain effects (mist, bramble, bloom, lava, current) and the
 * signature mechanic of each realm (sunburst, storm, vents). Pure simulation:
 * no DOM and no rendering, so it runs headless in tests. Everything random
 * goes through `match.rng`, so a seeded match replays identically.
 *
 * Neutral hazards are zones with `team: -1` and `src: null`; they hurt every
 * champion, friend and foe alike, and always show a telegraph first.
 */

import { addStatus, dealDamage, heal, spawnZone } from './combat.js';
import { resolveWorld } from './arena.js';
import { distSq } from '../core/util.js';

export const NEUTRAL_TEAM = -1;
const TERRAIN_TICK = 0.25;

export function initRealm(match) {
  const m = match.arena.mechanic || {};
  const state = { timer: m.first ?? m.interval ?? 0, tick: TERRAIN_TICK, vents: [] };
  if (m.type === 'vents') {
    state.vents = match.arena.terrain
      .filter((t) => t.type === 'vent')
      .map((t, i) => ({ t, timer: (m.first ?? m.interval) + (i % 2) * (m.interval / 2) }));
  }
  match.realmState = state;
}

/** Terrain a point lies in (used by tests and the AI). */
export function terrainAt(arena, x, y, pad = 0) {
  return arena.terrain.filter((t) => distSq(x, y, t.x, t.y) <= (t.r + pad) ** 2);
}

export function updateRealm(match, dt) {
  const arena = match.arena;
  const st = match.realmState;
  if (!st) return;

  /* ---------------- terrain ---------------- */
  st.tick -= dt;
  const doTick = st.tick <= 0;
  if (doTick) st.tick += TERRAIN_TICK;

  if (arena.terrain.length) {
    for (const u of match.units) {
      if (!u.alive) continue;
      let moved = false;
      for (const t of arena.terrain) {
        if (distSq(u.x, u.y, t.x, t.y) > (t.r + u.radius * 0.3) ** 2) continue;
        switch (t.type) {
          case 'mist':
            // Cloaked until the champion attacks or casts.
            if (match.time - u.lastAttackAt > 1.2) addStatus(u, 'stealth', 0.3, 1, null);
            break;
          case 'bramble':
            addStatus(u, 'slow', 0.25, 0.3, null);
            break;
          case 'bloom':
            if (doTick) heal(match, null, u, u.maxHp * 0.04 * TERRAIN_TICK);
            break;
          case 'lava':
            if (doTick && !u.dash) dealDamage(match, null, u, (t.dps || 45) * TERRAIN_TICK, { zone: true, kind: 'lava' });
            break;
          case 'current': {
            if (u.dash || u.channel) break;
            const speed = t.speed || 100;
            let vx = t.vx || 0;
            let vy = t.vy || 0;
            if (t.swirl) {
              const rx = u.x - t.x;
              const ry = u.y - t.y;
              const d = Math.hypot(rx, ry) || 1;
              vx = (-ry / d) * t.swirl;
              vy = (rx / d) * t.swirl;
            }
            u.x += vx * speed * dt;
            u.y += vy * speed * dt;
            moved = true;
            break;
          }
          default: break;
        }
        if (!u.alive) break;
      }
      if (moved && u.alive) resolveWorld(arena, u, u.radius);
    }
  }

  /* ---------------- signature mechanics ---------------- */
  const m = arena.mechanic;
  if (!m) return;
  switch (m.type) {
    case 'sunburst': {
      st.timer -= dt;
      if (st.timer <= 0) {
        st.timer = m.interval;
        spawnZone(match, {
          team: NEUTRAL_TEAM, src: null, x: match.relic.x, y: match.relic.y, r: m.radius, delay: 1.4, duration: 0.5,
          burst: { knock: m.knock }, color: '#ffd978', style: 'sunburst',
        });
        match.emit('announce', { text: 'The Relic flares — Sunburst!', tone: 'warn' });
      }
      break;
    }
    case 'storm': {
      st.timer -= dt;
      if (st.timer <= 0) {
        st.timer = m.interval * match.rng.range(0.8, 1.2);
        const alive = match.units.filter((u) => u.alive);
        let x;
        let y;
        if (alive.length && match.rng.chance(0.6)) {
          const t = match.rng.pick(alive);
          x = t.x + match.rng.range(-70, 70);
          y = t.y + match.rng.range(-70, 70);
        } else {
          x = match.rng.range(-arena.halfW * 0.7, arena.halfW * 0.7);
          y = match.rng.range(-arena.halfH * 0.7, arena.halfH * 0.7);
        }
        x = Math.max(-arena.halfW + 60, Math.min(arena.halfW - 60, x));
        y = Math.max(-arena.halfH + 60, Math.min(arena.halfH - 60, y));
        spawnZone(match, {
          team: NEUTRAL_TEAM, src: null, x, y, r: m.radius, delay: m.delay, duration: 0.5,
          burst: { damage: m.damage, stun: m.stun }, color: '#bfe9ff', style: 'strike',
        });
      }
      break;
    }
    case 'vents': {
      for (const v of st.vents) {
        v.timer -= dt;
        if (v.timer > 0) continue;
        v.timer = m.interval;
        spawnZone(match, {
          team: NEUTRAL_TEAM, src: null, x: v.t.x, y: v.t.y, r: v.t.r, delay: m.delay, duration: 0.6,
          burst: { damage: m.damage, knock: m.knock }, color: '#ff7a2e', style: 'vent',
        });
      }
      break;
    }
    default: break;
  }
}
