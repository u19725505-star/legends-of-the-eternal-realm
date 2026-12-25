import test from 'node:test';
import assert from 'node:assert/strict';

import { SaveStore, SAVE_KEY, SAVE_VERSION, migrations } from '../js/core/storage.js';
import {
  Progression, calculateMatchXp, createDefaultSave, levelFromXp, masteryFromXp, pickDailyChallenges,
} from '../js/systems/progression.js';
import { COSMETICS, xpToNextLevel } from '../js/data/progression-data.js';

class MockBackend {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

const fakeResult = (over = {}) => ({
  won: true, winner: 0, reason: 'relic', duration: 150, champion: 'auren', difficulty: 'warrior',
  kills: 3, deaths: 0, assists: 2, damage: 3200, damageTaken: 800, healing: 700,
  captureSeconds: 40, contestSeconds: 25, ultimatesCast: 3, abilitiesCast: 14,
  teamKills: [5, 2], attunement: [100, 0], roster: [], ...over,
});

const newProg = (backend = new MockBackend()) => new Progression(new SaveStore(createDefaultSave, backend));

/* ------------------------------------------------------------------ */

test('save store persists data between sessions (LocalStorage-style backend)', () => {
  const backend = new MockBackend();
  const p1 = newProg(backend);
  p1.setName('Seraphine');
  p1.recordMatch(fakeResult());
  const xp = p1.profile.xp;
  assert.ok(xp > 0);

  const p2 = newProg(backend); // "reload the page"
  assert.equal(p2.profile.name, 'Seraphine');
  assert.equal(p2.profile.xp, xp);
  assert.equal(p2.data.stats.matches, 1);
  assert.equal(p2.data.version, SAVE_VERSION);
  assert.ok(JSON.parse(backend.getItem(SAVE_KEY)).version === SAVE_VERSION, 'versioned payload');
});

test('corrupt save data is backed up and replaced by defaults', () => {
  const backend = new MockBackend();
  backend.setItem(SAVE_KEY, '{not json');
  const store = new SaveStore(createDefaultSave, backend);
  assert.equal(store.data.stats.matches, 0);
  assert.equal(backend.getItem(`${SAVE_KEY}.backup`), '{not json');
  assert.ok(store.lastError);
});

test('saves from a newer game version are not overwritten silently', () => {
  const backend = new MockBackend();
  backend.setItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION + 5, profile: { name: 'Future', xp: 999 } }));
  const store = new SaveStore(createDefaultSave, backend);
  assert.equal(store.data.profile.xp, 0);
  assert.ok(backend.getItem(`${SAVE_KEY}.backup`).includes('Future'));
});

test('older saves are migrated and missing keys are filled with defaults', () => {
  const backend = new MockBackend();
  // A v0 save without cosmetics / settings.
  backend.setItem(SAVE_KEY, JSON.stringify({ version: 0, profile: { name: 'Old', xp: 50 } }));
  migrations[0] = (d) => d;
  const store = new SaveStore(createDefaultSave, backend);
  delete migrations[0];
  assert.equal(store.data.profile.name, 'Old');
  assert.equal(store.data.profile.xp, 50);
  assert.ok(Array.isArray(store.data.cosmetics.owned), 'cosmetics filled in');
  assert.ok(store.data.settings, 'settings filled in');
  assert.equal(store.data.version, SAVE_VERSION);
});

test('failing storage degrades gracefully instead of throwing', () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); }, removeItem() {} };
  const prog = new Progression(new SaveStore(createDefaultSave, broken));
  const summary = prog.recordMatch(fakeResult());
  assert.equal(summary.persisted, false);
  assert.ok(prog.profile.xp > 0, 'still tracked in memory');
});

/* ------------------------------------------------------------------ */

test('level curve is monotonic and consistent', () => {
  assert.equal(levelFromXp(0).level, 1);
  assert.equal(levelFromXp(xpToNextLevel(1)).level, 2);
  assert.equal(levelFromXp(xpToNextLevel(1) - 1).level, 1);
  let prev = 0;
  for (let xp = 0; xp < 20000; xp += 137) {
    const l = levelFromXp(xp).level;
    assert.ok(l >= prev);
    prev = l;
  }
  assert.ok(masteryFromXp(0).rank === 1 && masteryFromXp(1e6).rank === 10);
});

test('recording a match updates XP, stats, mastery, history and unlocks achievements', () => {
  const prog = newProg();
  const summary = prog.recordMatch(fakeResult());
  const d = prog.data;
  assert.equal(d.stats.matches, 1);
  assert.equal(d.stats.wins, 1);
  assert.equal(d.stats.kills, 3);
  assert.equal(d.history.length, 1);
  assert.equal(d.mastery.auren.matches, 1);
  assert.ok(d.mastery.auren.xp > 0);
  const ids = summary.newAchievements.map((a) => a.id);
  for (const id of ['first_blood', 'first_victory', 'relic_attuned', 'flawless', 'hold_the_line', 'lifegiver', 'ultimate']) {
    assert.ok(ids.includes(id), `achievement ${id}`);
  }
  assert.ok(summary.newCosmetics.some((c) => c.id === 'skin_crimson'), 'first-victory cosmetic');
  assert.ok(summary.newCosmetics.some((c) => c.id === 'trail_stardust'));
  // achievements are not granted twice
  const again = prog.recordMatch(fakeResult());
  assert.equal(again.newAchievements.length, 0);
});

test('losses reset streaks and still give XP; forfeits give minimal XP and no progress credit', () => {
  const prog = newProg();
  prog.recordMatch(fakeResult());
  prog.recordMatch(fakeResult({ won: false, winner: 1, kills: 0, deaths: 3, assists: 0, damage: 500, healing: 0, captureSeconds: 0, contestSeconds: 0, ultimatesCast: 0 }));
  assert.equal(prog.data.stats.streak, 0);
  assert.equal(prog.data.stats.losses, 1);
  const before = prog.profile.xp;
  const s = prog.recordMatch(fakeResult({ reason: 'forfeit', won: false }));
  assert.equal(prog.profile.xp - before, 10);
  assert.equal(s.newAchievements.length, 0);
  assert.equal(calculateMatchXp(fakeResult({ reason: 'forfeit' })).total, 10);
});

test('leveling up unlocks level-gated cosmetics; locked cosmetics cannot be equipped', () => {
  const prog = newProg();
  const gilded = COSMETICS.find((c) => c.id === 'skin_gilded');
  assert.equal(prog.equip('skin_gilded'), false, 'locked');
  assert.equal(prog.equip('does_not_exist'), false);
  prog.profile.xp = 2000; // level ~9
  const unlocked = prog.evaluateCosmeticUnlocks();
  assert.ok(unlocked.some((c) => c.id === gilded.id));
  assert.ok(prog.equip('skin_gilded'));
  assert.equal(prog.matchCosmetics().skinColor, gilded.color);
  prog.save();
});

test('history is capped and cosmetics never touch combat stats', () => {
  const prog = newProg();
  for (let i = 0; i < 40; i++) prog.recordMatch(fakeResult());
  assert.equal(prog.data.history.length, 25);
  for (const c of COSMETICS) {
    assert.deepEqual(Object.keys(c).filter((k) => /dmg|damage|hp|health|speed|cooldown/i.test(k)), [], `${c.id} has no stat fields`);
  }
});

test('daily challenges are deterministic per date, progress and complete once', () => {
  const a = pickDailyChallenges('2030-01-05').map((c) => c.id);
  const b = pickDailyChallenges('2030-01-05').map((c) => c.id);
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);

  const prog = newProg();
  prog.ensureChallenges(new Date(2030, 0, 5));
  const ids = prog.data.challenges.items.map((i) => i.id);
  assert.deepEqual(ids, a);
  const summary = prog.recordMatch(fakeResult({ kills: 20, damage: 9000, healing: 2000, captureSeconds: 200, assists: 9, ultimatesCast: 5 }), new Date(2030, 0, 5));
  assert.ok(summary.completedChallenges.length >= 1);
  assert.ok(summary.challengeXp > 0);
  const done = prog.challengeView().filter((c) => c.done).length;
  const s2 = prog.recordMatch(fakeResult({ kills: 20, damage: 9000, healing: 2000, captureSeconds: 200, assists: 9, ultimatesCast: 5 }), new Date(2030, 0, 5));
  assert.equal(s2.completedChallenges.length, Math.max(0, 3 - done) > 0 ? s2.completedChallenges.length : 0);
  // new day refreshes
  prog.ensureChallenges(new Date(2030, 0, 6));
  assert.equal(prog.data.challenges.dateKey, '2030-01-06');
  assert.ok(prog.data.challenges.items.every((i) => i.progress === 0 && !i.done));
});

test('reset wipes progress', () => {
  const backend = new MockBackend();
  const prog = newProg(backend);
  prog.recordMatch(fakeResult());
  prog.resetAll();
  assert.equal(prog.profile.xp, 0);
  assert.equal(newProg(backend).data.stats.matches, 0);
});
