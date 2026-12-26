import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startedMatch, step, place } from './helpers.mjs';

const foes = (m) => m.units.filter((u) => u.team === 1);
const mates = (m) => m.units.filter((u) => u.team === 0 && !u.isPlayer);
const park = (m, units) => units.forEach((e) => { place(e, m.arena.spawns[1][0].x, m.arena.spawns[1][0].y); e.ai = null; });

test('Ilyra does not follow a retreating ally out of the circle', () => {
  const m = startedMatch('ilyra', { autopilot: true });
  const ily = m.player;
  const ally = mates(m)[0];
  park(m, foes(m));
  place(ily, m.relic.x, m.relic.y);
  place(ally, m.relic.x + m.relic.radius + 140, m.relic.y + 40);
  ally.hp = ally.maxHp * 0.25;
  ally.ai.retreating = true;
  step(m, 0.4);
  assert.notEqual(ily.ai.mode, 'support', 'a retreating ally is not a support target');
});

test('Ilyra still supports a hurt ally who is staying near the circle', () => {
  const m = startedMatch('ilyra', { autopilot: true });
  const ily = m.player;
  const ally = mates(m)[0];
  park(m, foes(m));
  ily.ai.role = 'objective';
  place(ily, m.relic.x, m.relic.y);
  place(ally, m.relic.x + 60, m.relic.y + 40);
  ally.hp = ally.maxHp * 0.5;
  ally.ai = null; // keep the ally still and not retreating for the probe window
  step(m, 0.3);
  assert.equal(ily.ai.mode, 'support');
});

test('objective-role ranged champions pick their fighting position inside the circle edge', () => {
  for (const champ of ['sorrel', 'zephyra']) {
    const m = startedMatch(champ, { autopilot: true });
    const u = m.player;
    const [foe, ...rest] = foes(m);
    park(m, rest);
    u.ai.role = 'objective';
    foe.ai = null;
    place(u, m.relic.x - (m.relic.radius - 30), m.relic.y);
    place(foe, m.relic.x + m.relic.radius + 90, m.relic.y);
    step(m, 0.5);
    assert.equal(u.ai.mode, 'fight', `${champ} should fight an enemy next to the circle`);
    const gd = Math.hypot(u.ai.goal.x - m.relic.x, u.ai.goal.y - m.relic.y);
    assert.ok(gd <= m.relic.radius - 20 + 0.5, `${champ} fight goal ${gd.toFixed(0)} should be within ${m.relic.radius - 20}`);
  }
});

test('melee objective champions keep the wider fight leash', () => {
  const m = startedMatch('auren', { autopilot: true });
  const u = m.player;
  const [foe, ...rest] = foes(m);
  park(m, rest);
  u.ai.role = 'objective';
  foe.ai = null;
  place(u, m.relic.x, m.relic.y);
  place(foe, m.relic.x + m.relic.radius + 120, m.relic.y);
  step(m, 0.5);
  assert.equal(u.ai.mode, 'fight');
  const gd = Math.hypot(u.ai.goal.x - m.relic.x, u.ai.goal.y - m.relic.y);
  assert.ok(gd > m.relic.radius - 20, 'melee chase target lies beyond the ranged leash');
});

test('a defensive ally backs up a human player who is fighting away from the circle', () => {
  const setup = (opts) => {
    const m = startedMatch('auren', opts);
    const ally = mates(m)[0];
    ally.ai.role = 'defensive';
    const foe = foes(m)[0];
    park(m, foes(m).slice(1));
    place(m.player, m.relic.x - 720, m.relic.y);
    place(foe, m.relic.x - 860, m.relic.y);
    foe.ai = null;
    place(ally, m.relic.x, m.relic.y + 40);
    return { m, ally };
  };
  const human = setup({});
  step(human.m, 0.4);
  assert.equal(human.ally.ai.mode, 'assist');
  assert.ok(Math.hypot(human.ally.ai.goal.x - human.m.player.x, human.ally.ai.goal.y - human.m.player.y) < 150);
  const auto = setup({ autopilot: true });
  step(auto.m, 0.4);
  assert.notEqual(auto.ally.ai.mode, 'assist', 'an AI-driven player is not "backed up"');
});
test('defensive-role ranged champions fight from near the circle edge, melee keeps the wide leash', () => {
  const probe = (champ) => {
    const m = startedMatch(champ, { autopilot: true });
    const u = m.player;
    const [foe, ...rest] = foes(m);
    park(m, rest);
    rest.forEach((e) => place(e, m.relic.x - 1000, m.relic.y - 600)); // keep the spare enemies out of the way
    u.ai.role = 'defensive';
    foe.ai = null;
    place(u, m.relic.x + m.relic.radius + 700, m.relic.y);
    place(foe, m.relic.x + m.relic.radius + 250, m.relic.y);
    step(m, 0.5);
    assert.equal(u.ai.mode, 'fight', `${champ} should fight an enemy near the circle`);
    return { gd: Math.hypot(u.ai.goal.x - m.relic.x, u.ai.goal.y - m.relic.y), radius: m.relic.radius };
  };
  for (const champ of ['sorrel', 'zephyra']) {
    const { gd, radius } = probe(champ);
    assert.ok(gd <= radius + 60 + 0.5, `${champ} fight goal ${gd.toFixed(0)} should be within ${radius + 60}`);
  }
  const melee = probe('dunmar');
  assert.ok(melee.gd > melee.radius + 60, 'melee defender may chase beyond the ranged leash');
});
