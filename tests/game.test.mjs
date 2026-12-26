import test from 'node:test';
import assert from 'node:assert/strict';

import { CHAMPIONS, PLAYABLE_IDS, ABILITY_SLOTS } from '../js/data/champions.js';
import { Match, MATCH_CONFIG } from '../js/game/match.js';
import { ARENA } from '../js/game/arena.js';
import { aimAt, basicAttack, castAbility, hasImplementation } from '../js/game/abilities.js';
import {
  addShield, addStatus, dealDamage, heal, hasStatus, totalShield, updateProjectiles,
} from '../js/game/combat.js';
import { DT, allies, enemies, freezeOthers, place, startedMatch, step } from './helpers.mjs';

/* ------------------------------------------------------------------ */
/* Data integrity                                                       */
/* ------------------------------------------------------------------ */

test('all seven champions are playable and none is documented as "future"', () => {
  assert.equal(PLAYABLE_IDS.length, 7);
  assert.deepEqual([...PLAYABLE_IDS].sort(), ['auren', 'dunmar', 'ilyra', 'nyriel', 'sorrel', 'thorne', 'zephyra']);
  const roles = new Set(PLAYABLE_IDS.map((id) => CHAMPIONS[id].role));
  assert.equal(roles.size, 7, 'seven distinct roles');
});

test('every playable champion has a basic attack, 3 abilities, an ultimate and working implementations', () => {
  for (const id of PLAYABLE_IDS) {
    const c = CHAMPIONS[id];
    assert.ok(c.basic.damage > 0 && c.basic.cooldown > 0, `${id} basic`);
    assert.ok(c.stats.maxHp > 0 && c.stats.speed > 0, `${id} stats`);
    assert.deepEqual(Object.keys(c.abilities), ABILITY_SLOTS);
    for (const slot of ABILITY_SLOTS) {
      const a = c.abilities[slot];
      assert.ok(a.cooldown > 0 && a.name && a.desc, `${id}.${slot} data`);
      assert.ok(hasImplementation(a.id), `${id}.${slot} (${a.id}) implemented`);
    }
  }
});

/* ------------------------------------------------------------------ */
/* Combat                                                               */
/* ------------------------------------------------------------------ */

test('basic attack hits in range, respects cooldown', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  const p = m.player;
  const e = enemies(m)[0];
  place(p, 0, 300); place(e, 60, 300);
  const hp = e.hp;
  assert.ok(basicAttack(m, p, aimAt(p, e.x, e.y)));
  assert.ok(e.hp < hp, 'enemy lost health');
  assert.equal(basicAttack(m, p, aimAt(p, e.x, e.y)), false, 'cooldown blocks immediate repeat');
  step(m, p.champ.basic.cooldown + 0.05);
  assert.ok(basicAttack(m, p, aimAt(p, e.x, e.y)), 'ready again after cooldown');
});

test('basic attack misses outside range / behind the attacker', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  const p = m.player;
  const e = enemies(m)[0];
  place(p, 0, 300); place(e, -200, 300);
  const hp = e.hp;
  basicAttack(m, p, { dx: 1, dy: 0, tx: 100, ty: 300 });
  assert.equal(e.hp, hp);
});

test('abilities set cooldowns, tick down and cannot be cast while on cooldown', () => {
  const m = startedMatch('thorne');
  freezeOthers(m);
  const p = m.player;
  place(p, 0, 300);
  const aim = aimAt(p, 200, 300);
  assert.ok(castAbility(m, p, 'a3', aim));
  assert.equal(p.cd.a3, p.champ.abilities.a3.cooldown);
  assert.equal(castAbility(m, p, 'a3', aim), false);
  step(m, 2);
  assert.ok(Math.abs(p.cd.a3 - (p.champ.abilities.a3.cooldown - 2)) < 0.1);
  step(m, p.champ.abilities.a3.cooldown);
  assert.equal(p.cd.a3, 0);
  assert.ok(castAbility(m, p, 'a3', aim));
});

test('stun blocks casting and attacking; root blocks movement only', () => {
  const m = startedMatch('nyriel');
  freezeOthers(m);
  const p = m.player;
  place(p, 0, 300);
  addStatus(p, 'stun', 1, 1, null);
  assert.equal(castAbility(m, p, 'a1', aimAt(p, 100, 300)), false);
  assert.equal(basicAttack(m, p, aimAt(p, 100, 300)), false);
  step(m, 1.1);
  const x0 = p.x;
  addStatus(p, 'root', 1, 1, null);
  m.update(DT, { mx: 1, my: 0, aim: null, basic: false, casts: [] });
  assert.equal(p.x, x0, 'rooted unit does not move');
  assert.ok(castAbility(m, p, 'a1', aimAt(p, 100, 300)), 'rooted unit can still cast');
});

test('damage order: shield absorbs first, damage reduction applies, invulnerable ignores damage', () => {
  const m = startedMatch('auren');
  const p = m.player;
  const e = enemies(m)[0];
  addShield(m, p, p, 100, 5);
  assert.equal(totalShield(p), 100);
  const hp = p.hp;
  dealDamage(m, e, p, 60 / e.dmgMult);
  assert.ok(p.hp === hp, 'shield absorbed all');
  assert.ok(Math.abs(totalShield(p) - 40) < 0.5);
  dealDamage(m, e, p, 100 / e.dmgMult);
  assert.ok(p.hp < hp && totalShield(p) === 0);

  const before = e.hp;
  addStatus(e, 'dr', 5, 0.5);
  dealDamage(m, p, e, 100);
  assert.ok(Math.abs(before - e.hp - 50 * p.dmgMult) < 1, '50% damage reduction');

  addStatus(p, 'invuln', 2);
  const hp2 = p.hp;
  dealDamage(m, e, p, 500);
  assert.equal(p.hp, hp2);
});

test('healing never exceeds max health and is credited to the healer', () => {
  const m = startedMatch('thorne');
  const p = m.player;
  const a = allies(m)[0];
  a.hp = a.maxHp - 30;
  const gained = heal(m, p, a, 500);
  assert.equal(gained, 30);
  assert.equal(a.hp, a.maxHp);
  assert.equal(p.stats.healing, 30);
});

test('Thorne mend heals allies, roots hit and root enemies, briarfield slows', () => {
  const m = startedMatch('thorne');
  freezeOthers(m);
  const p = m.player;
  const [a1] = allies(m);
  place(p, 0, 300); place(a1, 60, 300);
  a1.hp = a1.maxHp * 0.4;
  const hp = a1.hp;
  assert.ok(castAbility(m, p, 'a2', aimAt(p, 10, 300)));
  assert.ok(a1.hp > hp, 'instant heal');
  step(m, 4.5);
  assert.ok(a1.hp > hp + 80, 'heal over time');

  const e = enemies(m)[0];
  place(e, 250, 300);
  castAbility(m, p, 'a1', aimAt(p, 250, 300));
  step(m, 0.9);
  assert.ok(hasStatus(e, 'root'), 'rooted after delay');
  step(m, 2);
  const e2 = enemies(m)[1];
  place(e2, 200, 400);
  castAbility(m, p, 'a3', aimAt(p, 200, 400));
  step(m, 0.3);
  assert.ok(hasStatus(e2, 'slow'));
});

test('Auren shield bash stuns, aegis shields allies, pulse knocks back', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  const p = m.player;
  const e = enemies(m)[0];
  place(p, 0, 300); place(e, 150, 300);
  assert.ok(castAbility(m, p, 'a2', aimAt(p, 150, 300)));
  step(m, 0.4);
  assert.ok(e.hp < e.maxHp && hasStatus(e, 'stun'), 'bash damaged and stunned');

  castAbility(m, p, 'a1', aimAt(p, 1, 0));
  assert.ok(totalShield(p) > 0);

  place(e, p.x + 80, p.y);
  e.status = [];
  const x0 = e.x;
  castAbility(m, p, 'a3', aimAt(p, e.x, e.y));
  step(m, 0.4);
  assert.ok(e.x > x0 + 40, 'knocked back');
});

test('Nyriel: blink moves and empowers, veil hides, crescent pierces, eclipse needs a target', () => {
  const m = startedMatch('nyriel');
  freezeOthers(m);
  const p = m.player;
  place(p, -200, 300);
  castAbility(m, p, 'a2', aimAt(p, 100, 300));
  assert.ok(p.x > -20, 'blinked forward');
  assert.ok(hasStatus(p, 'empower'));

  castAbility(m, p, 'a3', aimAt(p, 1, 0));
  assert.ok(hasStatus(p, 'stealth'));

  const [e1, e2] = enemies(m);
  place(p, -300, 300); place(e1, -100, 300); place(e2, 50, 300);
  const h1 = e1.hp; const h2 = e2.hp;
  castAbility(m, p, 'a1', aimAt(p, 400, 300));
  step(m, 0.8);
  assert.ok(e1.hp < h1 && e2.hp < h2, 'projectile pierced both enemies');

  // ultimate: no enemy in reach -> not cast, no cooldown spent
  place(p, -800, -300);
  for (const e of enemies(m)) place(e, 900, 300);
  assert.equal(castAbility(m, p, 'ult', aimAt(p, 0, 0)), false);
  assert.equal(p.cd.ult, 0);
  // with an enemy nearby
  place(e1, -600, -300);
  const hpBefore = e1.hp;
  assert.ok(castAbility(m, p, 'ult', aimAt(p, e1.x, e1.y)));
  assert.ok(hasStatus(p, 'invuln'), 'untouchable while channelling');
  step(m, 1.4);
  assert.ok(hpBefore - e1.hp >= 58 * 5 * p.dmgMult * 0.9, `barrage dealt ${hpBefore - e1.hp}`);
  assert.ok(!p.channel);
});

test('projectiles are stopped by pillars', () => {
  const m = startedMatch('thorne');
  freezeOthers(m);
  const p = m.player;
  const o = ARENA.obstacles[0]; // (-340,-250)
  place(p, o.x - 200, o.y);
  const e = enemies(m)[0];
  place(e, o.x + 150, o.y);
  const hp = e.hp;
  basicAttack(m, p, aimAt(p, e.x, e.y));
  for (let i = 0; i < 60; i++) { updateProjectiles(m, DT); }
  assert.equal(e.hp, hp, 'pillar blocked the bolt');
});

/* ------------------------------------------------------------------ */
/* Death & respawn                                                      */
/* ------------------------------------------------------------------ */

test('killed champions respawn at their ward, healed, briefly invulnerable, and cannot capture while dead', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  const p = m.player;
  const e = enemies(m)[0];
  place(e, 0, 0); // standing in the relic circle
  step(m, 1);
  assert.ok(m.relic.progress[1] > 0, 'enemy was attuning');
  dealDamage(m, p, e, 99999);
  assert.equal(e.alive, false);
  assert.equal(p.stats.kills, 1);
  const prog = m.relic.progress[1];
  step(m, 1);
  assert.ok(m.relic.progress[1] <= prog, 'dead champion does not capture');
  step(m, m.respawnDelay() + 0.5);
  assert.ok(e.alive && e.hp === e.maxHp);
  const spawn = ARENA.spawns[1][e.spawnIndex];
  assert.ok(Math.hypot(e.x - spawn.x, e.y - spawn.y) < 5);
  assert.ok(hasStatus(e, 'invuln'));
});

test('killing every enemy does NOT win the match', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  const p = m.player;
  for (let round = 0; round < 4; round++) {
    for (const e of enemies(m)) if (e.alive) dealDamage(m, p, e, 99999);
    step(m, 2);
  }
  assert.ok(p.stats.kills >= 3);
  assert.equal(m.state, 'running');
  assert.equal(m.relic.progress[0], 0);
});

/* ------------------------------------------------------------------ */
/* Astral Relic                                                         */
/* ------------------------------------------------------------------ */

test('standing alone in the circle attunes the Relic and wins the match', () => {
  const m = startedMatch('auren', { realmId: 'verdant' }); // no circle-disrupting mechanic here
  freezeOthers(m);
  place(m.player, 0, 0);
  step(m, 10);
  const expected = MATCH_CONFIG.baseCaptureRate * 10;
  assert.ok(Math.abs(m.relic.progress[0] - expected) < expected * 0.1, `rate ~${MATCH_CONFIG.baseCaptureRate}/s, got ${m.relic.progress[0]}`);
  assert.equal(m.relic.status, 'attuning-player');
  step(m, 60);
  assert.equal(m.state, 'ended');
  assert.equal(m.result.won, true);
  assert.equal(m.result.reason, 'relic');
  assert.equal(m.result.kills, 0, 'won without a single kill');
});

test('more champions in the circle capture faster', () => {
  const solo = startedMatch('auren');
  freezeOthers(solo);
  place(solo.player, 0, 0);
  step(solo, 5);
  const trio = startedMatch('auren');
  freezeOthers(trio);
  place(trio.player, 0, 0);
  for (const a of allies(trio)) place(a, 20 * (a.id % 3) - 20, 40);
  step(trio, 5);
  assert.ok(trio.relic.progress[0] > solo.relic.progress[0] * 1.5);
});

test('enemy alone in the circle wins for the Hollow Court (defeat)', () => {
  const m = startedMatch('nyriel', { realmId: 'verdant' });
  freezeOthers(m);
  place(enemies(m)[0], 0, 0);
  step(m, 120);
  assert.equal(m.state, 'ended');
  assert.equal(m.result.won, false);
  assert.equal(m.result.reason, 'relic');
});

test('both teams in the circle = contested, nothing changes; enemy presence blocks capture', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  place(m.player, -40, 0);
  place(enemies(m)[0], 40, 0);
  m.player.status.push({ type: 'invuln', remaining: 99, value: 1 });
  enemies(m)[0].status.push({ type: 'invuln', remaining: 99, value: 1 });
  step(m, 8);
  assert.equal(m.relic.status, 'contested');
  assert.equal(m.relic.progress[0], 0);
  assert.equal(m.relic.progress[1], 0);
  assert.ok(m.player.stats.contestSeconds > 7);
});

test('an uncontested team drains the opposing attunement', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  m.relic.progress[1] = 50;
  place(m.player, 0, 0);
  step(m, 5);
  assert.ok(m.relic.progress[1] < 40, `drained, got ${m.relic.progress[1]}`);
  assert.ok(m.relic.progress[0] > 8);
});

test('empty circle slowly decays attunement', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  m.relic.progress[0] = 30;
  step(m, 10);
  assert.ok(m.relic.progress[0] < 30 && m.relic.progress[0] > 20);
});

test('time-out resolves by attunement, then kills, then damage', () => {
  let m = startedMatch('auren', { config: { timeLimit: 5 } });
  freezeOthers(m);
  m.relic.progress = [40, 10];
  step(m, 6);
  assert.equal(m.state, 'ended');
  assert.equal(m.result.won, true);
  assert.equal(m.result.reason, 'time');

  m = startedMatch('auren', { config: { timeLimit: 5 } });
  freezeOthers(m);
  m.relic.progress = [5, 40];
  place(m.player, 800, 600);
  step(m, 6);
  assert.equal(m.result.won, false);
});

test('ward fountains scorch intruders and heal their owners', () => {
  const m = startedMatch('auren');
  freezeOthers(m);
  const p = m.player;
  place(p, 930, 0); // enemy ward
  p.status.length = 0;
  step(m, 1.5);
  assert.ok(p.hp < p.maxHp - 200, `intruder burned (hp ${Math.round(p.hp)})`);
  step(m, 6);
  assert.equal(p.alive, false, 'a lingering intruder is eventually destroyed by the ward');
  const m2 = startedMatch('auren');
  freezeOthers(m2);
  m2.player.hp = 100;
  step(m2, 3);
  assert.ok(m2.player.hp > 300, 'own ward heals');
});

test('forfeit ends the match as a defeat with reason forfeit', () => {
  const m = startedMatch('auren');
  m.forfeit();
  assert.equal(m.state, 'ended');
  assert.equal(m.result.won, false);
  assert.equal(m.result.reason, 'forfeit');
});

/* ------------------------------------------------------------------ */
/* AI                                                                   */
/* ------------------------------------------------------------------ */

test('AI champions move, fight and use abilities (no stationary or random enemies)', () => {
  const fresh = new Match({ playerChampId: 'auren', seed: 99, difficulty: 'warrior' });
  while (fresh.state === 'countdown') fresh.update(DT, null);
  const start = new Map(fresh.units.map((u) => [u.id, { x: u.x, y: u.y, travelled: 0, px: u.x, py: u.y }]));
  const casts = new Map();
  for (let i = 0; i < 60 * 40; i++) {
    fresh.update(DT, null);
    for (const ev of fresh.events) if (ev.type === 'cast') casts.set(ev.unit.id, (casts.get(ev.unit.id) || 0) + 1);
    fresh.events.length = 0;
    for (const u of fresh.units) {
      const s = start.get(u.id);
      s.travelled += Math.hypot(u.x - s.px, u.y - s.py);
      s.px = u.x; s.py = u.y;
    }
    if (fresh.state === 'ended') break;
  }
  for (const u of fresh.units.filter((x) => !x.isPlayer)) {
    assert.ok(start.get(u.id).travelled > 300, `${u.name} moved (${Math.round(start.get(u.id).travelled)})`);
  }
  const totalCasts = [...casts.values()].reduce((a, b) => a + b, 0);
  assert.ok(totalCasts > 3, `AI cast abilities (${totalCasts})`);
  assert.ok(fresh.teamStat(0, 'damage') > 0 && fresh.teamStat(1, 'damage') > 0, 'both sides dealt damage');
});

test('objective AI heads for the Relic circle; aggressive AI hunts the player', () => {
  const m = new Match({ playerChampId: 'auren', seed: 7, difficulty: 'warrior' });
  while (m.state === 'countdown') m.update(DT, null);
  const player = m.player;
  // Park the player's allies away and put the player in a corner so the enemy team has nothing else to do.
  for (const a of allies(m)) a.ai = null;
  place(player, -800, -600);
  const roleOf = (u) => u.ai.role;
  let sawObjectiveInZone = false;
  let closestAggressive = Infinity;
  for (let i = 0; i < 60 * 25; i++) {
    m.update(DT, null);
    m.events.length = 0;
    for (const u of enemies(m)) {
      if (!u.alive) continue;
      if (roleOf(u) === 'objective' && Math.hypot(u.x, u.y) < ARENA.relic.zoneRadius) sawObjectiveInZone = true;
      if (roleOf(u) === 'aggressive') closestAggressive = Math.min(closestAggressive, Math.hypot(u.x - player.x, u.y - player.y));
    }
    if (!player.alive) break;
  }
  assert.ok(sawObjectiveInZone, 'objective AI entered the circle');
  assert.ok(closestAggressive < 450, `aggressive AI closed in on the player (${Math.round(closestAggressive)})`);
});

test('AI retreats towards its ward when badly hurt', () => {
  const m = new Match({ playerChampId: 'auren', seed: 5, difficulty: 'warrior' });
  while (m.state === 'countdown') m.update(DT, null);
  const e = enemies(m).find((u) => u.ai.role === 'aggressive');
  place(e, 0, 200);
  e.hp = e.maxHp * 0.12;
  e.lastDamagedAt = m.time;
  const d0 = Math.hypot(e.x - 930, e.y);
  for (let i = 0; i < 60 * 3; i++) { m.update(DT, null); m.events.length = 0; }
  assert.ok(Math.hypot(e.x - 930, e.y) < d0 - 150, 'moved towards own ward');
});

test('full AI-vs-AI matches always terminate with a valid result (all champions, all difficulties)', () => {
  for (const champ of PLAYABLE_IDS) {
    for (const difficulty of ['initiate', 'warrior', 'legend']) {
      const m = new Match({ playerChampId: champ, seed: 31 + champ.length, difficulty, autopilot: true });
      let n = 0;
      while (m.state !== 'ended' && n++ < 60 * 400) { m.update(DT, null); m.events.length = 0; }
      assert.equal(m.state, 'ended', `${champ}/${difficulty} ended`);
      const r = m.result;
      assert.ok(['relic', 'time', 'time-kills', 'time-damage'].includes(r.reason));
      assert.equal(r.roster.length, 6);
      for (const u of m.units) assert.ok(Number.isFinite(u.x) && Number.isFinite(u.y) && Number.isFinite(u.hp));
    }
  }
});
