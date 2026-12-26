import test from 'node:test';
import assert from 'node:assert/strict';
import { SaveStore } from '../js/core/storage.js';
import { Progression, createDefaultSave, levelFromXp } from '../js/systems/progression.js';
import { CHALLENGE_POOL, MAX_PLAYER_LEVEL } from '../js/data/progression-data.js';
import { PLAYABLE_IDS } from '../js/data/champions.js';
import { REALMS } from '../js/data/realms.js';
import { Match } from '../js/game/match.js';

class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }

function playResults(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const champ = PLAYABLE_IDS[i % PLAYABLE_IDS.length];
    const realm = REALMS[(i * 3) % REALMS.length];
    const m = new Match({ arena: realm.arena, playerChampId: champ, seed: 500 + i, difficulty: 'warrior', autopilot: true });
    let g = 0;
    while (m.state !== 'ended' && g++ < 60 * 400) m.update(1 / 60, null);
    out.push({ ...m.result, champion: champ, realm: realm.id, difficulty: 'warrior' });
  }
  return out;
}

const RESULTS = playResults(14);

test('real simulated matches yield finite, positive rewards and levels never go backwards', () => {
  const prog = new Progression(new SaveStore(createDefaultSave, new Mem()));
  let last = 1;
  RESULTS.forEach((r, i) => {
    const s = prog.recordMatch(r, new Date(Date.UTC(2026, 0, 1 + Math.floor(i / 3))));
    assert.ok(Number.isFinite(s.xp.total) && s.xp.total > 0, `match ${i} xp ${s.xp.total}`);
    const lvl = levelFromXp(prog.data.profile.xp).level;
    assert.ok(lvl >= last && lvl <= MAX_PLAYER_LEVEL);
    last = lvl;
  });
  assert.ok(prog.data.stats.matches === RESULTS.length);
});

test('every daily challenge can be completed by ordinary play within about a dozen matches', () => {
  for (const def of CHALLENGE_POOL) {
    const total = RESULTS.reduce((sum, r) => sum + def.metric(r), 0);
    assert.ok(total >= def.target, `challenge ${def.id} (${def.name}) reached only ${total} of ${def.target} over ${RESULTS.length} matches`);
  }
});

test('the level cap is not reachable in the first 30 matches (rewards stay paced)', () => {
  const prog = new Progression(new SaveStore(createDefaultSave, new Mem()));
  RESULTS.forEach((r) => prog.recordMatch(r, new Date(Date.UTC(2026, 2, 1))));
  const xpPerMatch = prog.data.profile.xp / RESULTS.length;
  assert.ok(levelFromXp(xpPerMatch * 30).level < MAX_PLAYER_LEVEL, `average ${xpPerMatch.toFixed(0)} XP per match would cap the level in 30 matches`);
});
