// Tutorial step sequence, tracked against a real headless match.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TUTORIAL_STEPS, TutorialTracker } from '../js/data/tutorial.js';
import { castAbility, aimAt, basicAttack } from '../js/game/abilities.js';
import { DT, enemies, allies, freezeOthers, place, startedMatch, step } from './helpers.mjs';

test('tutorial steps are complete and have text for keyboard and touch players', () => {
  assert.equal(TUTORIAL_STEPS.length, 7);
  assert.equal(new Set(TUTORIAL_STEPS.map((s) => s.id)).size, 7);
  for (const s of TUTORIAL_STEPS) assert.ok(s.title && s.keys.length > 20 && s.touch.length > 20 && typeof s.done === 'function');
});

test('tracker advances move -> relic -> attune -> attack -> ability -> ultimate -> finish, in order', () => {
  const m = startedMatch('auren', { difficulty: 'initiate' });
  freezeOthers(m);
  const p = m.player;
  const t = new TutorialTracker(m);
  const tick = (sec = DT) => { step(m, sec); return t.update(m, sec); };
  assert.equal(t.step.id, 'move');
  assert.equal(tick(), false, 'nothing happens until the player acts');
  place(p, p.x + 300, p.y);
  tick(); assert.equal(t.step.id, 'relic');
  place(p, 0, 0);
  tick(); assert.equal(t.step.id, 'attune');
  m.relic.progress[0] = 30;
  tick(); assert.equal(t.step.id, 'attack');
  for (let i = 0; i < 3; i++) { assert.ok(basicAttack(m, p, aimAt(p, 200, 0))); t.update(m, DT); step(m, 1); t.update(m, 1); }
  assert.equal(t.step.id, 'ability');
  castAbility(m, p, 'a1', aimAt(p, 200, 0)); castAbility(m, p, 'a3', aimAt(p, 200, 0));
  step(m, 0.3); t.update(m, 0.3);
  assert.equal(t.step.id, 'ultimate');
  castAbility(m, p, 'ult', aimAt(p, 200, 0));
  t.update(m, DT);
  assert.equal(t.step.id, 'finish');
  assert.equal(t.complete, false);
  for (let i = 0; i < 20; i++) t.update(m, 0.5);
  assert.equal(t.complete, true);
  assert.equal(t.step, null);
  assert.ok(enemies(m).length === 3 && allies(m).length === 2);
});
