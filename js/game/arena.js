/**
 * Arena helpers. Arena layouts live in data/realms.js (one per realm).
 * World origin is the arena centre. Team 0 (player side) holds the west
 * ward, team 1 holds the east ward. Every layout is symmetric so the mode is fair.
 */

import { DEFAULT_REALM_ID, getRealm } from '../data/realms.js';

export const TEAM_PLAYER = 0;
export const TEAM_ENEMY = 1;

/** The arena for a realm id (falls back to Dawnspire Reach). */
export function getArena(realmId) {
  return getRealm(realmId).arena;
}

/** Default arena (Dawnspire Reach: Observatory of First Light). */
export const ARENA = getArena(DEFAULT_REALM_ID);

/**
 * Pushes a circle out of the arena obstacles and bounds.
 * Mutates and returns the passed position object.
 */
export function resolveWorld(arena, pos, radius) {
  const hw = arena.halfW - radius;
  const hh = arena.halfH - radius;
  if (pos.x < -hw) pos.x = -hw;
  else if (pos.x > hw) pos.x = hw;
  if (pos.y < -hh) pos.y = -hh;
  else if (pos.y > hh) pos.y = hh;
  for (const o of arena.obstacles) {
    const dx = pos.x - o.x;
    const dy = pos.y - o.y;
    const min = o.r + radius;
    const d2 = dx * dx + dy * dy;
    if (d2 < min * min) {
      const d = Math.sqrt(d2) || 0.001;
      pos.x = o.x + (dx / d) * min;
      pos.y = o.y + (dy / d) * min;
    }
  }
  return pos;
}

/** True if a point lies inside any obstacle (optionally inflated by `pad`). */
export function pointBlocked(arena, x, y, pad = 0) {
  for (const o of arena.obstacles) {
    const dx = x - o.x;
    const dy = y - o.y;
    if (dx * dx + dy * dy < (o.r + pad) * (o.r + pad)) return true;
  }
  return false;
}

export function insideBounds(arena, x, y, pad = 0) {
  return Math.abs(x) <= arena.halfW - pad && Math.abs(y) <= arena.halfH - pad;
}

/** True when the straight line a->b is not blocked by an obstacle (optionally inflated by `pad`). */
export function lineClear(arena, ax, ay, bx, by, pad = 0) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  for (const o of arena.obstacles) {
    let t = ((o.x - ax) * dx + (o.y - ay) * dy) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = ax + dx * t;
    const cy = ay + dy * t;
    const ddx = cx - o.x;
    const ddy = cy - o.y;
    if (ddx * ddx + ddy * ddy < (o.r + pad) * (o.r + pad)) return false;
  }
  return true;
}
