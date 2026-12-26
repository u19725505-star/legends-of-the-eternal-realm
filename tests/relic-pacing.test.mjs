import test from 'node:test';
import assert from 'node:assert/strict';

import { REALMS } from '../js/data/realms.js';
import { PLAYABLE_IDS } from '../js/data/champions.js';
import { Match, MATCH_CONFIG } from '../js/game/match.js';
import { createRng } from '../js/core/util.js';

/**
 * Deterministic pacing guard: a small fixed sample of AI-vs-AI Warrior matches (2 per realm, fixed seeds).
 * The full study lives in tests/tools/balance-sim.mjs; this only guards against a regression of the Relic pacing
 * (most matches should be decided by capturing the Relic, not by the 6:00 clock) and against long stalemates.
 */
const DT = 1 / 60;
const PER_REALM = 2;

function playOut(realm, k) {
  const seed = 9000 + k * 101 + realm.id.length;
  const rng = createRng(seed);
  const pick = () => rng.shuffle(PLAYABLE_IDS).slice(0, 3);
  const [a, b] = [pick(), pick()];
  const m = new Match({
    realmId: realm.id, arena: realm.arena, playerChampId: a[0], allyChamps: a.slice(1), enemyChamps: b,
    seed, difficulty: 'warrior', autopilot: true,
  });
  let frozen = 0;
  let longestFrozen = 0;
  let last = [0, 0];
  const cap = Math.ceil((m.config.timeLimit + m.config.countdown + 30) / DT);
  for (let i = 0; i < cap && m.state !== 'ended'; i++) {
    m.update(DT);
    m.events.length = 0;
    const p = m.relic.progress;
    if (m.state === 'running' && p[0] === last[0] && p[1] === last[1]) frozen += DT; else frozen = 0;
    longestFrozen = Math.max(longestFrozen, frozen);
    last = [p[0], p[1]];
  }
  return { m, longestFrozen };
}

const runs = [];
const results = () => {
  if (!runs.length) for (const realm of REALMS) for (let k = 0; k < PER_REALM; k++) runs.push({ realm: realm.id, ...playOut(realm, k) });
  return runs;
};

test('relic pacing: most Warrior matches end by Relic capture, not by the clock', () => {
  const rs = results();
  assert.equal(rs.length, REALMS.length * PER_REALM);
  for (const r of rs) assert.equal(r.m.state, 'ended', `${r.realm} ended`);
  const captured = rs.filter((r) => r.m.result.reason === 'relic').length;
  assert.ok(captured / rs.length >= 0.6, `only ${captured}/${rs.length} matches ended by capture (config ${JSON.stringify(MATCH_CONFIG)})`);
});

test('relic pacing: kills never decide a match on their own and no Relic stalemate drags on', () => {
  for (const r of results()) {
    const reason = r.m.result.reason;
    assert.ok(['relic', 'time', 'time-kills', 'time-damage'].includes(reason), `${r.realm}: reason ${reason}`);
    if (reason === 'time-kills' || reason === 'time-damage') {
      assert.ok(Math.abs(r.m.relic.progress[0] - r.m.relic.progress[1]) <= 1, `${r.realm}: tie-break only on a level Relic`);
    }
    assert.ok(r.longestFrozen < 25, `${r.realm}: Relic frozen ${r.longestFrozen.toFixed(1)} s`);
    for (const v of r.m.relic.progress) assert.ok(Number.isFinite(v) && v >= 0 && v <= 100, `${r.realm}: progress ${v}`);
  }
});

test('relic pacing: the six-minute limit is unchanged', () => {
  assert.equal(MATCH_CONFIG.timeLimit, 360);
});
