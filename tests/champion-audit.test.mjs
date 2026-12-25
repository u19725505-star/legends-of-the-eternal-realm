import test from 'node:test';
import assert from 'node:assert/strict';

import { describeMatch, runMatch, DT } from './tools/balance-sim.mjs';
import { createObserver, runAudited, buildJobs } from './tools/champion-audit.mjs';

/**
 * Guard tests for the champion audit tooling (tests/tools/champion-audit.mjs). They do NOT depend on balance outcomes:
 * they only check that the observer is read-only, that its books reconcile with the game's own unit stats, and that it is deterministic.
 * (Importing the tool must not start its CLI, which is what the main guard provides.)
 */
const DESCS = [
  describeMatch(1000, 'dawnspire', 'warrior', 0),
  describeMatch(1000, 'dawnspire', 'warrior', 1),
  describeMatch(1000, 'cinderfall', 'warrior', 2),
];

test('importing the audit tool does not run its CLI and the harness exports are usable', () => {
  assert.equal(typeof runAudited, 'function');
  assert.equal(typeof createObserver, 'function');
  assert.equal(DT, 1 / 60);
});

test('observer is read-only: audited and plain runs end identically', () => {
  for (const d of DESCS) {
    const plain = runMatch(d);
    const audited = runAudited(d);
    for (const k of ['winner', 'reason', 'duration', 'progress', 'kills', 'longestFrozen', 'longestContested']) {
      assert.deepEqual(audited[k], plain[k], `${d.realmId}#${d.index} ${k}`);
    }
    assert.ok(audited.ok && !audited.invalid);
  }
});

test('audit totals reconcile with the game\'s unit stats', () => {
  for (const d of DESCS) {
    const r = runAudited(d);
    const rc = r.audit.recon;
    const tol = (a, b) => Math.abs(a - b) <= 1e-4 * Math.max(1, Math.abs(a), Math.abs(b));
    assert.ok(tol(rc.statsDamage, rc.dmgEvents), `damage ${rc.statsDamage} vs ${rc.dmgEvents}`);
    assert.ok(tol(rc.dmgEvents, rc.bucketDamage), `buckets ${rc.dmgEvents} vs ${rc.bucketDamage}`);
    assert.ok(tol(rc.statsHealing, rc.healEvents + rc.shieldEvents), `healing ${rc.statsHealing} vs ${rc.healEvents + rc.shieldEvents}`);
    assert.equal(r.audit.units.length, 6);
    for (const u of r.audit.units) {
      assert.ok(u.circle <= u.alive + 0.01, 'circle time cannot exceed alive time');
      assert.ok(u.shield.absorbed <= u.shield.granted + 0.5, 'absorbed cannot exceed granted');
      assert.ok(u.alive <= r.audit.runSec + 0.01);
    }
  }
});

test('audit data is deterministic across re-runs', () => {
  const a = runAudited(DESCS[0]);
  const b = runAudited(DESCS[0]);
  assert.equal(JSON.stringify(a.audit), JSON.stringify(b.audit));
});

test('counterfactual jobs change exactly one slot, flag duplicates and keep seed, roles and spawns', () => {
  const jobs = buildJobs({ design: 'swap', bases: 2, baseSeed: 1000, difficulty: 'warrior', realms: ['dawnspire'], forcedRole: null });
  assert.equal(jobs.length, 14);
  for (let b = 0; b < 2; b++) {
    const group = jobs.slice(b * 7, b * 7 + 7);
    const { team, slot } = group[0].cf;
    const base = describeMatch(1000, 'dawnspire', 'warrior', b);
    assert.equal(new Set(group.map((j) => j.cf.champ)).size, 7);
    for (const j of group) {
      assert.equal(j.seed, base.seed);
      assert.deepEqual(j.roles, base.roles);
      assert.deepEqual(j.spawnPerm, base.spawnPerm);
      assert.equal(j.comps[team][slot], j.cf.champ);
      assert.deepEqual(j.comps[1 - team], base.comps[1 - team]);
      for (let i = 0; i < 3; i++) if (i !== slot) assert.equal(j.comps[team][i], base.comps[team][i]);
      assert.equal(j.cf.dupSame, j.comps[team].filter((c) => c === j.cf.champ).length > 1);
    }
  }
});

test('forced-role paired jobs only change roles', () => {
  const normal = buildJobs({ design: 'paired', pairs: 1, baseSeed: 1000, difficulty: 'warrior', realms: ['ironhold'], forcedRole: null });
  const forced = buildJobs({ design: 'paired', pairs: 1, baseSeed: 1000, difficulty: 'warrior', realms: ['ironhold'], forcedRole: 'aggressive' });
  assert.equal(forced.length, 2);
  forced.forEach((j, i) => {
    assert.deepEqual(j.roles, ['aggressive', 'aggressive', 'aggressive']);
    assert.deepEqual(j.comps, normal[i].comps);
    assert.equal(j.seed, normal[i].seed);
  });
});
