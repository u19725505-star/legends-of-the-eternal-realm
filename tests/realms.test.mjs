// The seven realms: data integrity, fairness, navigation, mechanics and AI behaviour.
import test from 'node:test';
import assert from 'node:assert/strict';

import { REALMS, REALM_IDS, getRealm } from '../js/data/realms.js';
import { CHAMPIONS, PLAYABLE_IDS } from '../js/data/champions.js';
import { Match } from '../js/game/match.js';
import { castAbility, aimAt, basicAttack } from '../js/game/abilities.js';
import { getArena, pointBlocked, resolveWorld } from '../js/game/arena.js';
import { addStatus, hasStatus, removeStatus } from '../js/game/combat.js';
import { terrainAt } from '../js/game/realm-mechanics.js';
import { arenaIntroFor } from '../js/data/lore.js';
import { DT, enemies, allies, freezeOthers, place, startedMatch, step } from './helpers.mjs';

const realmMatch = (realmId, champ = 'auren', opts = {}) => startedMatch(champ, { realmId, ...opts });

test('exactly seven realms with the established names, all playable, each with lore and a distinct theme', () => {
  assert.deepEqual(REALMS.map((r) => r.name), [
    'Dawnspire Reach', 'Moonveil Marches', 'Rootbound Wilds', 'Cinderfall Expanse', 'Stormcrown Peaks', 'Stillwater Deep', 'Ironhold Deeps',
  ]);
  assert.equal(new Set(REALM_IDS).size, 7);
  assert.equal(new Set(REALMS.map((r) => r.theme.id)).size, 7, 'seven visual identities');
  assert.equal(new Set(REALMS.map((r) => r.arena.mechanic.type)).size, 7, 'seven different mechanics');
  assert.equal(new Set(REALMS.map((r) => r.homeChampion)).size, 7, 'each realm has its own champion');
  for (const r of REALMS) {
    assert.ok(r.playable, `${r.id} playable`);
    assert.ok(r.lore.length > 150 && r.intro.length > 40 && r.mechanicSummary.length > 30, `${r.id} text`);
    assert.ok(r.environment.length >= 3);
    assert.ok(CHAMPIONS[r.homeChampion], `${r.id} home champion exists`);
    const intro = arenaIntroFor(r);
    assert.ok(intro.objectives.length >= 5 && intro.objectives.at(-1).includes(r.mechanicName));
    assert.equal(getRealm(r.id), r);
    assert.equal(getArena(r.id), r.arena);
  }
  assert.equal(getRealm('nope').id, 'dawnspire', 'unknown ids fall back to the first realm');
});

const same = (a, b) => Math.abs(a - b) < 0.01;
const hasCounterpart = (list, o, fx, fy) => list.some((q) => same(q.x, fx * o.x) && same(q.y, fy * o.y) && same(q.r, o.r) && (q.kind || q.type) === (o.kind || o.type));

test('arenas are fair: obstacles and terrain are mirror- or rotation-symmetric', () => {
  for (const r of REALMS) {
    const a = r.arena;
    for (const list of [a.obstacles, a.terrain]) {
      const mirror = list.every((o) => hasCounterpart(list, o, -1, 1));
      const rotate = list.every((o) => hasCounterpart(list, o, -1, -1));
      assert.ok(mirror || rotate, `${r.id} layout symmetric`);
    }
    assert.ok(same(a.wards[0].x, -a.wards[1].x) && same(a.spawns[0][0].x, -a.spawns[1][0].x));
  }
});

test('arena geometry is valid: inside bounds, spawns/wards/relic are clear of obstacles and hazards', () => {
  for (const r of REALMS) {
    const a = r.arena;
    assert.ok(a.halfW >= 1000 && a.halfH >= 650);
    for (const o of a.obstacles) {
      assert.ok(Math.abs(o.x) + o.r <= a.halfW && Math.abs(o.y) + o.r <= a.halfH, `${r.id} obstacle in bounds`);
      assert.ok(Math.hypot(o.x - a.relic.x, o.y - a.relic.y) - o.r > a.relic.zoneRadius * 0.55, `${r.id} Relic circle is open`);
      for (const w of a.wards) assert.ok(Math.hypot(o.x - w.x, o.y - w.y) - o.r > 90, `${r.id} ward is open`);
    }
    for (const t of a.terrain) {
      assert.ok(Math.abs(t.x) + t.r <= a.halfW + 1 && Math.abs(t.y) + t.r <= a.halfH + 1, `${r.id} ${t.type} in bounds`);
      if (['lava', 'vent'].includes(t.type)) {
        assert.ok(Math.hypot(t.x, t.y) - t.r > a.relic.zoneRadius + 15, `${r.id} ${t.type} does not cover the Relic circle`);
        for (const w of a.wards) assert.ok(Math.hypot(t.x - w.x, t.y - w.y) - t.r > w.radius, `${r.id} ${t.type} clear of wards`);
        for (const team of a.spawns) for (const s of team) assert.ok(Math.hypot(t.x - s.x, t.y - s.y) > t.r + 30, `${r.id} ${t.type} clear of spawns`);
      }
    }
    for (const team of a.spawns) for (const s of team) assert.ok(!pointBlocked(a, s.x, s.y, 30), `${r.id} spawn free`);
    assert.ok(!pointBlocked(a, 0, 0, 30));
  }
});

/** Grid flood fill using a champion-sized body; hazards (lava) count as impassable. */
function reachable(arena, from, radius = 26, step = 24) {
  const key = (ix, iy) => `${ix},${iy}`;
  const free = (x, y) => Math.abs(x) <= arena.halfW - radius && Math.abs(y) <= arena.halfH - radius && !pointBlocked(arena, x, y, radius)
    && !arena.terrain.some((t) => t.type === 'lava' && Math.hypot(x - t.x, y - t.y) < t.r + radius * 0.3);
  const seen = new Set([key(Math.round(from.x / step), Math.round(from.y / step))]);
  const queue = [[Math.round(from.x / step), Math.round(from.y / step)]];
  while (queue.length) {
    const [ix, iy] = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ix + dx;
      const ny = iy + dy;
      const k = key(nx, ny);
      if (seen.has(k) || !free(nx * step, ny * step)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return (x, y) => seen.has(key(Math.round(x / step), Math.round(y / step)));
}

test('navigation: from every spawn a champion can walk to the Relic, the enemy ward and every other spawn', () => {
  for (const r of REALMS) {
    const a = r.arena;
    const can = reachable(a, a.spawns[0][0]);
    assert.ok(can(0, 0), `${r.id} reaches the Relic`);
    assert.ok(can(a.relic.zoneRadius * 0.7, 0) && can(0, a.relic.zoneRadius * 0.7), `${r.id} circle edge`);
    for (const team of a.spawns) for (const s of team) assert.ok(can(s.x, s.y), `${r.id} spawn reachable`);
    for (const w of a.wards) assert.ok(can(w.x, w.y));
  }
});

test('collision: units are pushed out of obstacles and held inside the arena in every realm', () => {
  for (const r of REALMS) {
    const a = r.arena;
    const o = a.obstacles[0];
    const pos = { x: o.x + 1, y: o.y + 1 };
    resolveWorld(a, pos, 20);
    assert.ok(Math.hypot(pos.x - o.x, pos.y - o.y) >= o.r + 20 - 0.5, `${r.id} pushed out of obstacle`);
    const far = { x: 99999, y: -99999 };
    resolveWorld(a, far, 20);
    assert.ok(far.x <= a.halfW - 20 && far.y >= -a.halfH + 20);
  }
});

test('every realm builds a valid match for each champion with a symmetric roster, ward zones and Relic', () => {
  for (const r of REALMS) {
    for (const champ of PLAYABLE_IDS) {
      const m = new Match({ playerChampId: champ, realmId: r.id, seed: 3 });
      assert.equal(m.arena, r.arena);
      assert.equal(m.realmId, r.id);
      assert.equal(m.units.length, 6);
      assert.equal(m.units.filter((u) => u.team === 0).length, 3);
      assert.equal(m.units.filter((u) => u.team === 1).length, 3);
      assert.equal(m.zones.filter((z) => z.style === 'ward').length, 2);
      assert.deepEqual([m.relic.x, m.relic.y, m.relic.radius], [0, 0, r.arena.relic.zoneRadius]);
      for (const u of m.units) assert.ok(!pointBlocked(r.arena, u.x, u.y, u.radius * 0.5), `${r.id}/${champ} ${u.name} spawn`);
    }
  }
});

/* ---------------- mechanics ---------------- */

const firstOf = (arena, type) => arena.terrain.find((t) => t.type === type);

test('Dawnspire: Sunburst warns, then hurls every champion out of the Relic circle', () => {
  const m = realmMatch('dawnspire');
  m.config.baseCaptureRate = 0.5; // isolate the Sunburst from pacing: a lone capturer must not win before the first burst (30 s)
  freezeOthers(m);
  place(m.player, 0, 0);
  let sawWarning = false;
  for (let i = 0; i < 60 * 35 && !sawWarning; i++) {
    step(m, 0.25);
    if (m.zones.some((z) => z.style === 'sunburst' && z.delay > 0)) sawWarning = true;
  }
  assert.ok(sawWarning, 'telegraphed zone appears');
  assert.ok(Math.hypot(m.player.x, m.player.y) < 30, 'still inside during the warning');
  step(m, 1.8);
  assert.ok(Math.hypot(m.player.x, m.player.y) > m.relic.radius, 'knocked out of the circle');
});

test('Moonveil: mist cloaks champions until they attack', () => {
  const m = realmMatch('moonveil');
  freezeOthers(m);
  const mist = firstOf(m.arena, 'mist');
  const p = m.player;
  place(p, mist.x, mist.y);
  step(m, 0.3);
  assert.ok(hasStatus(p, 'stealth'), 'cloaked in the mist');
  castAbility(m, p, 'a1', aimAt(p, 1, 0));
  removeStatus(p, 'stealth');
  step(m, 0.6);
  assert.ok(!hasStatus(p, 'stealth'), 'attacking keeps the veil off for a moment');
  step(m, 1.5);
  assert.ok(hasStatus(p, 'stealth'), 'cloak returns');
  place(p, 0, 0);
  step(m, 0.5);
  place(p, 0, 0);
  removeStatus(p, 'stealth');
  step(m, 0.3);
  assert.ok(!hasStatus(p, 'stealth'), 'no cloak outside the mist');
});

test('Moonveil: hidden champions are not targeted by AI from a distance', () => {
  const m = realmMatch('moonveil', 'auren', { seed: 9 });
  const mist = firstOf(m.arena, 'mist');
  const foe = enemies(m).find((u) => u.ai);
  place(foe, 300, 0);
  place(m.player, mist.x, mist.y);
  addStatus(m.player, 'stealth', 3, 1);
  for (const u of enemies(m)) if (u !== foe) u.ai = null;
  step(m, 1);
  assert.notEqual(foe.ai.target, m.player, 'cannot see the cloaked champion');
});

test('Rootbound Wilds: brambles slow, blooms heal', () => {
  const m = realmMatch('verdant');
  freezeOthers(m);
  const p = m.player;
  const bramble = firstOf(m.arena, 'bramble');
  place(p, bramble.x, bramble.y);
  step(m, 0.2);
  assert.ok(hasStatus(p, 'slow'));
  const x0 = p.x;
  m.update(DT, { mx: 1, my: 0, aim: null, basic: false, casts: [] });
  assert.ok(p.x - x0 < p.speed * DT * 0.8, 'moves slower in brambles');

  const bloom = firstOf(m.arena, 'bloom');
  place(p, bloom.x, bloom.y);
  p.hp = p.maxHp * 0.5;
  p.lastDamagedAt = m.time;
  const hp = p.hp;
  step(m, 3);
  assert.ok(p.hp - hp > p.maxHp * 0.1, `bloom healed (${Math.round(p.hp - hp)})`);
});

test('Cinderfall Expanse: lava burns, never credits a kill, and can finish a champion', () => {
  const m = realmMatch('cinderfall');
  freezeOthers(m);
  const lava = firstOf(m.arena, 'lava');
  const e = enemies(m)[0];
  place(e, lava.x, lava.y);
  const hp = e.hp;
  step(m, 1);
  assert.ok(hp - e.hp > 35 && hp - e.hp < 70, `about ${lava.dps} damage per second (${Math.round(hp - e.hp)})`);
  e.hp = 30;
  step(m, 2);
  assert.equal(e.alive, false, 'lava kills');
  assert.equal(m.player.stats.kills, 0, 'no kill credit');
  assert.ok(m.units.every((u) => !hasStatus(u, 'invuln') || u.alive));
});

test('Stormcrown Peaks: lightning is telegraphed, then damages and stuns everyone caught (both teams)', () => {
  const m = realmMatch('stormcrown');
  freezeOthers(m);
  let zone = null;
  for (let i = 0; i < 60 * 14 && !zone; i++) {
    step(m, 0.1);
    zone = m.zones.find((z) => z.style === 'strike' && z.delay > 0.5);
  }
  assert.ok(zone, 'strike warning appears');
  assert.equal(zone.team, -1, 'neutral hazard');
  const p = m.player;
  const e = enemies(m)[0];
  place(p, zone.x, zone.y);
  place(e, zone.x + 20, zone.y);
  const far = enemies(m)[1];
  place(far, zone.x + 700, zone.y > 0 ? zone.y - 400 : zone.y + 400);
  const hp = p.hp;
  const farHp = far.hp;
  while (zone.delay > 0) step(m, 0.1);
  step(m, 0.1);
  assert.ok(p.hp < hp - 60 && hasStatus(p, 'stun'), 'player hit and stunned');
  assert.ok(e.hp < e.maxHp - 60 && hasStatus(e, 'stun'), 'enemy hit too');
  assert.equal(far.hp, farHp, 'untouched far away');
});

test('Stillwater Deep: swirling and straight currents carry champions', () => {
  const m = realmMatch('stillwater');
  freezeOthers(m);
  const swirl = m.arena.terrain.find((t) => t.swirl);
  const p = m.player;
  place(p, swirl.x + 120, swirl.y);
  const a0 = Math.atan2(p.y - swirl.y, p.x - swirl.x);
  step(m, 1.5);
  const a1 = Math.atan2(p.y - swirl.y, p.x - swirl.x);
  const turned = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
  assert.ok(Math.sign(turned) === Math.sign(swirl.swirl) && Math.abs(turned) > 0.3, `circulated ${turned.toFixed(2)} rad`);

  const drift = m.arena.terrain.find((t) => t.vx !== undefined);
  place(p, drift.x, drift.y);
  const x0 = p.x;
  const y0 = p.y;
  step(m, 1);
  assert.ok(Math.abs(p.x - x0) + Math.abs(p.y - y0) > 40);
  assert.equal(p.x > x0 ? 1 : -1, Math.sign(drift.vx) || 1);
  assert.ok(Math.abs(p.x) <= m.arena.halfW && Math.abs(p.y) <= m.arena.halfH);
});

test('Ironhold Deeps: vents erupt on a rhythm after a warning, burning and throwing champions back', () => {
  const m = realmMatch('ironhold');
  freezeOthers(m);
  let zone = null;
  const p = m.player;
  const vent = firstOf(m.arena, 'vent');
  place(p, vent.x, vent.y);
  addStatus(p, 'invuln', 0.01);
  for (let i = 0; i < 60 * 14 && !zone; i++) {
    place(p, vent.x, vent.y);
    p.status = [];
    step(m, 0.1);
    zone = m.zones.find((z) => z.style === 'vent' && z.delay > 0.3 && Math.hypot(z.x - vent.x, z.y - vent.y) < 5);
  }
  assert.ok(zone, 'vent warning appears');
  place(p, vent.x + 10, vent.y);
  const hp = p.hp;
  while (zone.delay > 0) step(m, 0.05);
  step(m, 0.5);
  assert.ok(hp - p.hp >= 60, 'burned');
  assert.ok(Math.hypot(p.x - vent.x, p.y - vent.y) > 60, 'thrown back');
});

test('realm mechanics never break the Relic rules: kills still do not win, capture still works', () => {
  for (const r of REALMS) {
    const m = realmMatch(r.id);
    freezeOthers(m);
    const p = m.player;
    addStatus(p, 'invuln', 9999);
    place(p, 0, 0);
    step(m, 6);
    assert.ok(m.relic.progress[0] > 5 || r.id === 'dawnspire' || r.id === 'ironhold' || r.id === 'stormcrown', `${r.id} attunes`);
    for (const e of enemies(m)) if (e.alive) e.hp = 0.001;
    step(m, 0.2);
    assert.equal(m.state, 'running', `${r.id}: eliminating the enemy never ends the match`);
  }
});

/* ---------------- AI in every realm ---------------- */

test('AI-vs-AI matches terminate with a valid result in every realm and nothing goes non-finite', () => {
  for (const r of REALMS) {
    for (const seed of [11, 12]) {
      const champ = PLAYABLE_IDS[(seed + r.id.length) % PLAYABLE_IDS.length];
      const m = new Match({ playerChampId: champ, realmId: r.id, seed, difficulty: 'warrior', autopilot: true });
      let n = 0;
      while (m.state !== 'ended' && n++ < 60 * 400) { m.update(DT, null); m.events.length = 0; }
      assert.equal(m.state, 'ended', `${r.id} ended`);
      assert.equal(m.result.realm, r.id);
      for (const u of m.units) assert.ok(Number.isFinite(u.x + u.y + u.hp), `${r.id} finite`);
    }
  }
});

test('AI reaches the Relic circle in every realm (navigation around pillars, trees, anvils and coral)', () => {
  for (const r of REALMS) {
    const m = new Match({ playerChampId: 'auren', realmId: r.id, seed: 21, difficulty: 'warrior' });
    while (m.state === 'countdown') m.update(DT, null);
    for (const a of allies(m)) a.ai = null;
    place(m.player, m.arena.spawns[0][0].x, 600);
    const inside = new Set();
    for (let i = 0; i < 60 * 40; i++) {
      m.update(DT, null);
      m.events.length = 0;
      for (const u of enemies(m)) if (u.alive && Math.hypot(u.x, u.y) < m.relic.radius) inside.add(u.id);
    }
    assert.ok(inside.size >= 1, `${r.id}: an AI champion reached the circle`);
  }
});

test('AI avoids lava: champions spend almost no time inside it', () => {
  const m = new Match({ playerChampId: 'auren', realmId: 'cinderfall', seed: 4, difficulty: 'warrior', autopilot: true });
  let frames = 0;
  let inLava = 0;
  for (let i = 0; i < 60 * 120 && m.state !== 'ended'; i++) {
    m.update(DT, null);
    m.events.length = 0;
    for (const u of m.units) {
      if (!u.alive) continue;
      frames += 1;
      if (terrainAt(m.arena, u.x, u.y).some((t) => t.type === 'lava')) inLava += 1;
    }
  }
  assert.ok(inLava / frames < 0.03, `AI in lava ${(100 * inLava / frames).toFixed(2)}% of the time`);
});

test('AI dodges telegraphed lightning when not on Initiate difficulty', () => {
  const m = new Match({ playerChampId: 'auren', realmId: 'stormcrown', seed: 6, difficulty: 'warrior' });
  while (m.state === 'countdown') m.update(DT, null);
  const foe = enemies(m).find((u) => u.ai.role === 'objective');
  for (const u of m.units) if (u !== foe) { if (!u.isPlayer) u.ai = null; place(u, u === m.player ? -900 : 900, u.isPlayer ? 0 : 500); }
  place(foe, 0, 0);
  m.zones.push({ id: 9001, team: -1, src: null, x: foe.x, y: foe.y, r: 90, delay: 1.3, maxDelay: 1.3, duration: 0.5, tick: 0.5, tickT: 0, age: 0, burst: { damage: 85, stun: 0.7 }, style: 'strike', color: '#fff', enemy: null, ally: null });
  const hp = foe.hp;
  for (let i = 0; i < 60 * 1.6; i++) { m.update(DT, null); m.events.length = 0; }
  assert.ok(foe.hp >= hp - 1 || Math.hypot(foe.x, foe.y) > 90, 'stepped out of the strike zone');
  assert.ok(!hasStatus(foe, 'stun'));
});

test('difficulty changes enemy strength', () => {
  const easy = new Match({ playerChampId: 'auren', difficulty: 'initiate', seed: 1 });
  const hard = new Match({ playerChampId: 'auren', difficulty: 'legend', seed: 1 });
  const foe = (m) => m.units.find((u) => u.team === 1);
  assert.ok(foe(hard).maxHp > foe(easy).maxHp);
  assert.ok(foe(hard).dmgMult > foe(easy).dmgMult);
  assert.ok(hard.units.find((u) => u.team === 1).ai.diff.react < easy.units.find((u) => u.team === 1).ai.diff.react);
});

test('realms of the Relic: time-out decides by attunement in any realm', () => {
  for (const r of REALMS) {
    const m = realmMatch(r.id, 'auren', { config: { timeLimit: 5 } });
    freezeOthers(m);
    m.relic.progress = [30, 5];
    place(m.player, 800, 500);
    step(m, 6);
    assert.equal(m.state, 'ended');
    assert.equal(m.result.won, true);
    assert.equal(m.result.reason, 'time');
  }
});
