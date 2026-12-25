/**
 * Arena definition: "Observatory of First Light".
 * World origin is the arena centre. Team 0 (player side) holds the west
 * ward, team 1 holds the east ward. The layout is mirror-symmetric so the
 * mode is fair; future realms can supply their own arena object.
 */

export const TEAM_PLAYER = 0;
export const TEAM_ENEMY = 1;

export const ARENA = {
  id: 'observatory',
  name: 'Observatory of First Light',
  halfW: 1100,
  halfH: 700,
  relic: { x: 0, y: 0, zoneRadius: 175 },
  /** Ward fountains: heal friends, scorch enemies. */
  wards: [
    { team: TEAM_PLAYER, x: -930, y: 0, radius: 150 },
    { team: TEAM_ENEMY, x: 930, y: 0, radius: 150 },
  ],
  spawns: [
    [{ x: -930, y: 0 }, { x: -890, y: -70 }, { x: -890, y: 70 }],
    [{ x: 930, y: 0 }, { x: 890, y: -70 }, { x: 890, y: 70 }],
  ],
  /** Circular pillars: block movement and projectiles. */
  obstacles: [
    { x: -340, y: -250, r: 46 }, { x: 340, y: -250, r: 46 },
    { x: -340, y: 250, r: 46 }, { x: 340, y: 250, r: 46 },
    { x: 0, y: -390, r: 54 }, { x: 0, y: 390, r: 54 },
    { x: -620, y: -400, r: 62 }, { x: 620, y: -400, r: 62 },
    { x: -620, y: 400, r: 62 }, { x: 620, y: 400, r: 62 },
    { x: -610, y: 0, r: 38 }, { x: 610, y: 0, r: 38 },
  ],
};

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
