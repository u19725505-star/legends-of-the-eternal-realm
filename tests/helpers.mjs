// Shared helpers for the headless test-suite.
import { Match } from '../js/game/match.js';

export const DT = 1 / 60;

/** Creates a match and fast-forwards through the countdown. */
export function startedMatch(champ = 'auren', opts = {}) {
  const m = new Match({ playerChampId: champ, seed: 1234, difficulty: 'warrior', ...opts });
  let guard = 0;
  while (m.state === 'countdown' && guard++ < 2000) m.update(DT, null);
  m.events.length = 0;
  return m;
}

export function step(m, seconds, intent = null) {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n && m.state !== 'ended'; i++) {
    m.update(DT, intent);
    m.events.length = 0;
  }
}

/** Removes AI control from everyone except the player and parks them at their ward. */
export function freezeOthers(m) {
  for (const u of m.units) {
    if (u.isPlayer) continue;
    u.ai = null;
    const s = m.arena.spawns[u.team][u.spawnIndex];
    u.x = s.x; u.y = s.y;
  }
}

export const enemies = (m) => m.units.filter((u) => u.team === 1);
export const allies = (m) => m.units.filter((u) => u.team === 0 && !u.isPlayer);

export function place(u, x, y) { u.x = x; u.y = y; }
