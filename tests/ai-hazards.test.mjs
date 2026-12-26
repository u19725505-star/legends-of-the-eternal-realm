import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REALMS } from '../js/data/realms.js';
import { steer, currentPush } from '../js/game/ai.js';
import { startedMatch, place } from './helpers.mjs';

const realm = (id) => REALMS.find((r) => r.id === id);
const mk = (id, champ = 'auren', difficulty = 'warrior') => startedMatch(champ, { arena: realm(id).arena, autopilot: true, difficulty });

test('AI swerves around a bramble patch that lies between it and its goal (and Initiate does not)', () => {
  const probe = (difficulty, goalFn) => {
    const m = mk('verdant', 'auren', difficulty);
    const b = m.arena.terrain.find((t) => t.type === 'bramble');
    const u = m.units.find((x) => x.team === 1 && !x.isPlayer);
    place(u, b.x - b.r - 70, b.y + 8);
    return steer(m, u, u.ai, goalFn(b), 1 / 60);
  };
  const across = (b) => ({ x: b.x + b.r + 200, y: b.y });
  const warrior = probe('warrior', across);
  const initiate = probe('initiate', across);
  assert.ok(Math.abs(warrior.y - initiate.y) > 0.2, `bramble should deflect Warrior (${warrior.y.toFixed(2)} vs ${initiate.y.toFixed(2)})`);
});

test('AI does not detour when its goal is inside the bramble patch', () => {
  const probe = (difficulty) => {
    const m = mk('verdant', 'auren', difficulty);
    const b = m.arena.terrain.find((t) => t.type === 'bramble');
    const u = m.units.find((x) => x.team === 1 && !x.isPlayer);
    place(u, b.x - b.r - 70, b.y + 8);
    return steer(m, u, u.ai, { x: b.x, y: b.y }, 1 / 60);
  };
  const w = probe('warrior');
  const i = probe('initiate');
  assert.ok(Math.hypot(w.x - i.x, w.y - i.y) < 0.05, 'goal inside the patch: same heading as an AI that ignores brambles');
});

test('AI leans against a water current so it still reaches its goal', () => {
  const m = mk('stillwater');
  const cur = m.arena.terrain.find((t) => t.type === 'current' && t.vx);
  const u = m.units.find((x) => x.team === 1 && !x.isPlayer);
  place(u, cur.x, cur.y);
  const push = currentPush(m.arena, u);
  assert.ok(push && Math.hypot(push.x, push.y) > 0);
  const goal = { x: u.x - push.y * 10, y: u.y + push.x * 10 }; // perpendicular to the drift
  const dir = steer(m, u, u.ai, goal, 1 / 60);
  // net velocity = dir * speed + push must point at the goal (zero component along the drift)
  const net = { x: dir.x * u.speed + push.x, y: dir.y * u.speed + push.y };
  const dot = (net.x * push.x + net.y * push.y) / Math.hypot(push.x, push.y);
  assert.ok(Math.abs(dot) < 0.15 * u.speed, `drift not cancelled, residual ${dot.toFixed(1)}`);
});

test('currentPush is null outside every current', () => {
  const m = mk('stillwater');
  const u = m.units[0];
  place(u, m.arena.spawns[0][0].x, m.arena.spawns[0][0].y);
  assert.equal(currentPush(m.arena, u), null);
});
