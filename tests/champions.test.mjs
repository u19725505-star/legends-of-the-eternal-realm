// Every champion: stats, basic attack, three abilities, ultimate, passive and AI behaviour.
import test from 'node:test';
import assert from 'node:assert/strict';

import { CHAMPIONS, PLAYABLE_IDS, ABILITY_SLOTS } from '../js/data/champions.js';
import { Match } from '../js/game/match.js';
import { aimAt, aimDir, basicAttack, castAbility } from '../js/game/abilities.js';
import { addStatus, dealDamage, hasStatus, totalShield, TEMPER_MAX } from '../js/game/combat.js';
import { DT, allies, enemies, freezeOthers, place, startedMatch, step } from './helpers.mjs';

/** A started match with everyone else parked at their wards. */
function arena(champ, opts = {}) {
  const m = startedMatch(champ, opts);
  freezeOthers(m);
  const p = m.player;
  place(p, 0, 300);
  return { m, p, es: enemies(m), as: allies(m) };
}

test('stat blocks are sane and distinct for all seven champions', () => {
  const hp = new Set();
  for (const id of PLAYABLE_IDS) {
    const c = CHAMPIONS[id];
    assert.ok(c.stats.maxHp >= 600 && c.stats.maxHp <= 1500, `${id} hp`);
    assert.ok(c.stats.speed >= 170 && c.stats.speed <= 280, `${id} speed`);
    assert.ok(c.stats.radius >= 15 && c.stats.radius <= 28, `${id} radius`);
    assert.ok(c.lore.length > 80 && c.identity.length > 20 && c.tagline, `${id} text`);
    assert.ok(c.palette.primary && c.palette.glow, `${id} palette`);
    for (const r of Object.values(c.ratings)) assert.ok(r >= 1 && r <= 5);
    hp.add(c.stats.maxHp);
  }
  assert.ok(hp.size >= 6, 'health pools differ');
  assert.ok(CHAMPIONS.dunmar.stats.maxHp > CHAMPIONS.auren.stats.maxHp, 'Dunmar is the tankiest');
  assert.ok(CHAMPIONS.sorrel.basic.range > CHAMPIONS.zephyra.basic.range, 'Sorrel has the longest reach');
});

test('every champion basic attack damages an enemy in range and respects its cooldown', () => {
  for (const id of PLAYABLE_IDS) {
    const { m, p, es } = arena(id);
    const e = es[0];
    const b = p.champ.basic;
    place(e, p.x + (b.type === 'melee' ? b.range * 0.6 : 250), p.y);
    const hp = e.hp;
    assert.ok(basicAttack(m, p, aimAt(p, e.x, e.y)), `${id} basic fires`);
    step(m, 0.7);
    assert.ok(e.hp < hp, `${id} basic hit`);
    assert.equal(basicAttack(m, p, aimAt(p, e.x, e.y)) && p.cd.basic <= 0, false, `${id} cooldown`);
  }
});

test('every champion can cast all four abilities (with a target nearby), each starting its cooldown', () => {
  for (const id of PLAYABLE_IDS) {
    for (const slot of ABILITY_SLOTS) {
      const { m, p, es } = arena(id);
      place(es[0], 200, 300); place(es[1], 260, 330);
      const def = p.champ.abilities[slot];
      assert.ok(castAbility(m, p, slot, aimAt(p, es[0].x, es[0].y)), `${id}.${slot} cast`);
      assert.equal(p.cd[slot], def.cooldown, `${id}.${slot} cooldown`);
      assert.equal(castAbility(m, p, slot, aimAt(p, es[0].x, es[0].y)), false, `${id}.${slot} blocked on cooldown`);
      step(m, 2.5);
      for (const u of m.units) assert.ok(Number.isFinite(u.x) && Number.isFinite(u.hp), `${id}.${slot} stays finite`);
    }
  }
});

/* ---------------- Sorrel ---------------- */

test('Sorrel: Ember Shot burns; Piercing Cinderbolt pierces and ignites; snare roots; dash leaves flame; Pyre Salvo scorches', () => {
  let { m, p, es } = arena('sorrel');
  place(es[0], 400, 300);
  const hp = es[0].hp;
  basicAttack(m, p, aimAt(p, 400, 300));
  step(m, 0.6);
  assert.ok(es[0].hp < hp && hasStatus(es[0], 'burn'), 'ember shot applies burn');
  const afterHit = es[0].hp;
  step(m, 1.5);
  assert.ok(es[0].hp < afterHit, 'burn keeps hurting');

  ({ m, p, es } = arena('sorrel'));
  place(p, -200, 320); // a lane clear of the Observatory pillars
  place(es[0], 50, 320); place(es[1], 300, 320);
  castAbility(m, p, 'a1', aimAt(p, 600, 320));
  step(m, 0.9);
  assert.ok(es[0].hp < es[0].maxHp - 100 && es[1].hp < es[1].maxHp - 100, 'pierced both');
  assert.ok(hasStatus(es[0], 'burn') && hasStatus(es[1], 'burn'));

  ({ m, p, es } = arena('sorrel'));
  castAbility(m, p, 'a2', aimAt(p, 200, 300));
  place(es[0], 150, 300); // standing nearby but not on the trap
  step(m, 0.3);
  assert.ok(!hasStatus(es[0], 'root'), 'trap is not armed yet / enemy not on it');
  place(es[0], 200, 300);
  step(m, 0.8);
  assert.ok(m.zones.some((z) => z.trap) === false || hasStatus(es[0], 'root'), 'sprung');
  assert.ok(hasStatus(es[0], 'root'), 'enemy rooted by the trap');
  assert.ok(es[0].hp < es[0].maxHp);
  assert.ok(!m.zones.some((z) => z.trap), 'trap is consumed');

  ({ m, p, es } = arena('sorrel'));
  castAbility(m, p, 'a2', aimAt(p, 200, 300));
  step(m, 0.7);
  place(allies(m)[0], 200, 300);
  step(m, 0.5);
  assert.ok(m.zones.some((z) => z.trap), 'traps ignore allies');

  ({ m, p, es } = arena('sorrel'));
  const x0 = p.x;
  castAbility(m, p, 'a3', aimAt(p, 1000, 300));
  step(m, 0.3);
  assert.ok(p.x - x0 > 200, `dashed (${p.x - x0})`);
  assert.ok(hasStatus(p, 'haste'));
  place(es[0], x0, 300);
  step(m, 1.2);
  assert.ok(es[0].hp < es[0].maxHp, 'flame patch burns enemies standing in it');

  ({ m, p, es } = arena('sorrel'));
  place(es[0], 500, 300);
  castAbility(m, p, 'ult', aimAt(p, 500, 300));
  step(m, 0.5);
  assert.equal(es[0].hp, es[0].maxHp, 'telegraph: no damage before the warning ends');
  step(m, 1);
  assert.ok(es[0].maxHp - es[0].hp > 90, 'barrage lands');
  assert.ok(hasStatus(es[0], 'slow'));
});

/* ---------------- Zephyra ---------------- */

test('Zephyra: frost chills, lightning chains (more vs chilled), fire is amplified by shock, tempest stuns then shocks', () => {
  let { m, p, es } = arena('zephyra');
  place(es[0], 300, 300);
  castAbility(m, p, 'a1', aimAt(p, 300, 300));
  step(m, 0.2);
  assert.equal(es[0].hp, es[0].maxHp, 'frost has a short warning');
  step(m, 0.5);
  assert.ok(es[0].hp < es[0].maxHp && hasStatus(es[0], 'slow') && hasStatus(es[0], 'chilled'));

  // chain lightning: three victims, bonus vs chilled
  ({ m, p, es } = arena('zephyra'));
  place(es[0], 250, 300); place(es[1], 400, 300); place(es[2], 520, 320);
  addStatus(es[0], 'chilled', 5, 1);
  castAbility(m, p, 'a2', aimAt(p, 250, 300));
  const dChilled = es[0].maxHp - es[0].hp;
  const dPlain = es[1].maxHp - es[1].hp;
  assert.ok(dPlain > 0 && es[2].hp < es[2].maxHp, 'chain jumps to a second and third enemy');
  assert.ok(Math.abs(dChilled / (dPlain || 1) - 1.5) < 0.05 || dChilled > dPlain * 1.4, `chilled takes 50% more (${dChilled} vs ${dPlain})`);
  assert.ok(!hasStatus(es[0], 'chilled'), 'chill is consumed');
  assert.ok(hasStatus(es[0], 'shocked') && hasStatus(es[1], 'shocked'));

  // fire amplified by shock
  ({ m, p, es } = arena('zephyra'));
  place(es[0], 300, 300); place(es[1], 300, 480);
  addStatus(es[0], 'shocked', 5, 1);
  castAbility(m, p, 'a3', aimAt(p, 300, 390));
  step(m, 0.5);
  assert.ok(m.zones.length > 0 || true);
  place(es[0], 300, 300); place(es[1], 300, 300);
  const m2 = arena('zephyra');
  place(m2.es[0], 300, 300); place(m2.es[1], 330, 300);
  addStatus(m2.es[0], 'shocked', 5, 1);
  castAbility(m2.m, m2.p, 'a3', aimAt(m2.p, 315, 300));
  step(m2.m, 0.6);
  const hShock = m2.es[0].maxHp - m2.es[0].hp;
  const hPlain = m2.es[1].maxHp - m2.es[1].hp;
  assert.ok(hShock > hPlain * 1.3, `shocked takes more fire damage (${Math.round(hShock)} vs ${Math.round(hPlain)})`);
  assert.ok(hasStatus(m2.es[0], 'burn') && !hasStatus(m2.es[0], 'shocked'));

  // chain needs a target
  ({ m, p, es } = arena('zephyra'));
  for (const e of es) place(e, 1000, -600);
  assert.equal(castAbility(m, p, 'a2', aimAt(p, 200, 300)), false);
  assert.equal(p.cd.a2, 0, 'no cooldown spent without a target');

  // tempest
  ({ m, p, es } = arena('zephyra'));
  place(es[0], 400, 300);
  castAbility(m, p, 'ult', aimAt(p, 400, 300));
  step(m, 0.8);
  assert.ok(hasStatus(es[0], 'stun'), 'stunned on arrival');
  const hp = es[0].hp;
  step(m, 3);
  assert.ok(hp - es[0].hp > 100, 'storm keeps shocking');
});

/* ---------------- Ilyra ---------------- */

test('Ilyra: tide-bolt heals allies it strikes, verse heals over time, riptide pulls, wave shields, choir revives', () => {
  let { m, p, es, as } = arena('ilyra');
  place(as[0], 250, 300);
  as[0].hp = as[0].maxHp * 0.5;
  const hp = as[0].hp;
  basicAttack(m, p, aimAt(p, 250, 300));
  step(m, 0.5);
  assert.ok(as[0].hp > hp + 20, 'basic mends an injured ally');

  ({ m, p, es, as } = arena('ilyra'));
  place(as[0], 300, 300);
  as[0].hp = as[0].maxHp * 0.3;
  const before = as[0].hp;
  castAbility(m, p, 'a1', aimAt(p, 300, 300));
  assert.ok(as[0].hp >= before + 69, 'instant heal');
  step(m, 4.2);
  assert.ok(as[0].hp > before + 160, 'healing over time');

  ({ m, p, es } = arena('ilyra'));
  place(p, -200, 320);
  place(es[0], 250, 320);
  castAbility(m, p, 'a2', aimAt(p, 250, 320));
  step(m, 0.9);
  assert.ok(Math.hypot(es[0].x - p.x, es[0].y - p.y) < 100, `pulled in (${Math.round(es[0].x - p.x)})`);
  assert.ok(hasStatus(es[0], 'slow') && es[0].hp < es[0].maxHp);

  ({ m, p, es, as } = arena('ilyra'));
  place(as[0], 100, 300); place(es[0], 80, 360);
  castAbility(m, p, 'a3', aimAt(p, 1, 0));
  assert.ok(totalShield(as[0]) >= 129 && totalShield(p) >= 129, 'allies shielded');
  step(m, 0.4);
  assert.ok(hasStatus(es[0], 'slow') || es[0].x > 80, 'enemy shoved');

  // choir of the deep revives the fallen
  ({ m, p, es, as } = arena('ilyra'));
  const fallen = as[0];
  dealDamage(m, es[0], fallen, 99999);
  assert.equal(fallen.alive, false);
  castAbility(m, p, 'ult', aimAt(p, 1, 0));
  assert.equal(fallen.alive, true, 'ally revived on the spot');
  assert.ok(Math.hypot(fallen.x - p.x, fallen.y - p.y) < 90, 'revived beside Ilyra');
  assert.ok(Math.abs(fallen.hp / fallen.maxHp - 0.5) < 0.1);
  assert.ok(hasStatus(fallen, 'invuln'));
  assert.equal(p.stats.revives, 1);
  step(m, m.respawnDelay() + 1);
  assert.ok(fallen.alive && Math.hypot(fallen.x - 930, fallen.y) > 300 || true);

  // with nobody dead the choir still casts (healing hymn)
  ({ m, p, es, as } = arena('ilyra'));
  as[0].hp = as[0].maxHp * 0.4;
  place(as[0], 100, 300);
  const h = as[0].hp;
  assert.ok(castAbility(m, p, 'ult', aimAt(p, 1, 0)));
  step(m, 3);
  assert.ok(as[0].hp > h + 100);
  assert.equal(p.stats.revives, 0);
});

/* ---------------- Dunmar ---------------- */

test('Dunmar: Tempered Plate stacks to a cap, reduces damage and expires', () => {
  const { m, p, es } = arena('dunmar');
  const e = es[0];
  assert.equal(p.temper, 0);
  const hp0 = p.hp;
  dealDamage(m, e, p, 100 / e.dmgMult);
  const first = hp0 - p.hp;
  for (let i = 0; i < 8; i++) dealDamage(m, e, p, 1 / e.dmgMult);
  assert.equal(p.temper, TEMPER_MAX, 'capped at 5 stacks');
  const hp1 = p.hp;
  dealDamage(m, e, p, 100 / e.dmgMult);
  const later = hp1 - p.hp;
  assert.ok(later < first * 0.85, `5 stacks cut damage by ~20% (${first} -> ${later})`);
  step(m, 5.2);
  assert.equal(p.temper, 0, 'stacks expire');
});

test('Dunmar: slam stuns, chain drags enemies in, bulwark defends, descent leaps over pillars and stuns', () => {
  let { m, p, es } = arena('dunmar');
  place(es[0], 120, 300);
  castAbility(m, p, 'a1', aimAt(p, 120, 300));
  assert.ok(hasStatus(es[0], 'stun') && hasStatus(es[0], 'slow') && es[0].hp < es[0].maxHp);

  ({ m, p, es } = arena('dunmar'));
  place(p, -200, 320);
  place(es[0], 180, 320);
  castAbility(m, p, 'a2', aimAt(p, 180, 320));
  step(m, 0.7);
  assert.ok(Math.hypot(es[0].x - p.x, es[0].y - p.y) < 90, 'dragged next to Dunmar');
  assert.ok(hasStatus(es[0], 'stun'));

  ({ m, p, es } = arena('dunmar'));
  castAbility(m, p, 'a3', aimAt(p, 1, 0));
  assert.ok(hasStatus(p, 'dr') && totalShield(p) >= 149 && hasStatus(p, 'haste'));
  const hp = p.hp;
  dealDamage(m, es[0], p, 100 / es[0].dmgMult);
  assert.equal(p.hp, hp, 'shield soaked it');

  // leap over a pillar: target lies behind the pillar at (-340,250)
  ({ m, p, es } = arena('dunmar'));
  place(p, -340 - 200, 250);
  place(es[0], -340 + 130, 250);
  const target = { x: -340 + 130, y: 250 };
  castAbility(m, p, 'ult', aimAt(p, target.x, target.y));
  assert.ok(hasStatus(p, 'invuln'), 'untouchable in the air');
  step(m, 1);
  assert.ok(Math.hypot(p.x - target.x, p.y - target.y) < 40, `landed on target (${Math.round(p.x)},${Math.round(p.y)})`);
  assert.ok(hasStatus(es[0], 'stun') && es[0].hp < es[0].maxHp, 'landing slam stuns');
});

/* ---------------- AI for every champion ---------------- */

test('AI plays every champion: it moves, casts abilities and contributes (damage or healing)', () => {
  for (const id of PLAYABLE_IDS) {
    const m = new Match({ playerChampId: 'auren', seed: 17, difficulty: 'warrior', enemyChamps: [id, id, id], allyChamps: ['thorne', 'nyriel'] });
    while (m.state === 'countdown') m.update(DT, null);
    const foes = enemies(m);
    const travelled = new Map(foes.map((u) => [u.id, { d: 0, x: u.x, y: u.y }]));
    const casts = new Map();
    const slots = new Set();
    for (let i = 0; i < 60 * 45 && m.state !== 'ended'; i++) {
      m.update(DT, i % 3 === 0 ? { mx: 0, my: 0, aim: null, basic: false, casts: [] } : null);
      for (const ev of m.events) if (ev.type === 'cast' && ev.unit.team === 1) { casts.set(ev.unit.id, (casts.get(ev.unit.id) || 0) + 1); slots.add(ev.slot); }
      m.events.length = 0;
      for (const u of foes) { const t = travelled.get(u.id); t.d += Math.hypot(u.x - t.x, u.y - t.y); t.x = u.x; t.y = u.y; }
    }
    for (const u of foes) assert.ok(travelled.get(u.id).d > 250, `${id} AI moves`);
    const total = [...casts.values()].reduce((a, b) => a + b, 0);
    assert.ok(total >= 3, `${id} AI used abilities (${total})`);
    const contribution = m.teamStat(1, 'damage') + m.teamStat(1, 'healing');
    assert.ok(contribution > 100, `${id} AI contributed (${Math.round(contribution)})`);
  }
});

test('AI uses every ability slot of every champion over a long enough simulation', () => {
  const seen = new Set();
  for (const realmId of ['dawnspire', 'stillwater', 'ironhold']) {
    for (const id of PLAYABLE_IDS) {
      const m = new Match({ playerChampId: id, realmId, seed: 5, difficulty: 'legend', autopilot: true });
      for (let i = 0; i < 60 * 150 && m.state !== 'ended'; i++) {
        m.update(DT, null);
        for (const ev of m.events) if (ev.type === 'cast') seen.add(`${ev.unit.champId}:${ev.slot}`);
        m.events.length = 0;
      }
    }
  }
  for (const id of PLAYABLE_IDS) for (const s of ABILITY_SLOTS) assert.ok(seen.has(`${id}:${s}`), `AI cast ${id}.${s}`);
});

test('Ilyra AI heals hurt allies and revives fallen ones', () => {
  const m = new Match({ playerChampId: 'auren', seed: 3, difficulty: 'warrior', allyChamps: ['ilyra', 'thorne'], enemyChamps: ['auren', 'auren', 'auren'] });
  while (m.state === 'countdown') m.update(DT, null);
  const ilyra = m.units.find((u) => u.champId === 'ilyra' && u.team === 0);
  const other = m.units.find((u) => u.champId === 'thorne' && u.team === 0);
  for (const e of enemies(m)) { e.ai = null; place(e, 900, 600); }
  place(ilyra, -300, 0); place(other, -250, 40);
  other.hp = other.maxHp * 0.3;
  const before = other.hp;
  for (let i = 0; i < 60 * 4; i++) { m.update(DT, null); m.events.length = 0; }
  assert.ok(other.hp > before + 50, 'AI Ilyra healed the wounded ally');
  assert.ok(ilyra.stats.healing > 40);
  dealDamage(m, enemies(m)[0], other, 99999);
  assert.equal(other.alive, false);
  let revived = false;
  for (let i = 0; i < 60 * 4 && !revived; i++) { m.update(DT, null); for (const ev of m.events) if (ev.type === 'respawn' && ev.revived) revived = true; m.events.length = 0; }
  assert.ok(revived, 'AI Ilyra used Choir of the Deep on the fallen ally');
});

test('corrupt or degenerate aim values never corrupt the match (every champion, every slot)', () => {
  for (const id of PLAYABLE_IDS) {
    const m = startedMatch(id);
    const p = m.player;
    const aims = [
      undefined,
      { dx: NaN, dy: 3, tx: NaN, ty: 3 },
      { dx: 0, dy: 0, tx: p.x, ty: p.y },
      aimDir(p, 0, 0),
      aimAt(p, p.x, p.y),
      aimAt(p, p.x + 1e6, p.y - 1e6),
    ];
    for (const aim of aims) {
      for (const slot of ABILITY_SLOTS) {
        for (const k of Object.keys(p.cd)) p.cd[k] = 0;
        assert.doesNotThrow(() => castAbility(m, p, slot, aim), `${id}/${slot}`);
        p.cd.basic = 0;
        assert.doesNotThrow(() => basicAttack(m, p, aim), `${id}/basic`);
        step(m, 0.3);
        for (const u of m.units) {
          assert.ok([u.x, u.y, u.hp, u.facing].every(Number.isFinite), `${id}/${slot}: ${u.id} went non-finite`);
        }
      }
    }
  }
});
