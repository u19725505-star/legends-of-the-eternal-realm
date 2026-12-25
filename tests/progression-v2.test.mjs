// Save version 2: migration from the first release, recovery, per-realm records, codex, new achievements.
import test from 'node:test';
import assert from 'node:assert/strict';

import { SaveStore, SAVE_KEY, SAVE_VERSION, migrate } from '../js/core/storage.js';
import { Progression, createDefaultSave } from '../js/systems/progression.js';
import { ACHIEVEMENTS, COSMETICS, CHALLENGE_POOL } from '../js/data/progression-data.js';
import { PLAYABLE_IDS } from '../js/data/champions.js';
import { REALM_IDS } from '../js/data/realms.js';
import { Match } from '../js/game/match.js';

class MockBackend {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

const result = (over = {}) => ({
  won: true, winner: 0, reason: 'relic', duration: 150, champion: 'auren', realm: 'dawnspire', difficulty: 'warrior',
  kills: 2, deaths: 1, assists: 1, damage: 2000, damageTaken: 900, healing: 100,
  captureSeconds: 30, contestSeconds: 10, ultimatesCast: 1, abilitiesCast: 9, revives: 0,
  teamKills: [3, 2], attunement: [100, 20], roster: [], ...over,
});
const prog = (b = new MockBackend()) => new Progression(new SaveStore(createDefaultSave, b));

/** What a player of the first release (save version 1, three champions) would have stored. */
const v1Save = () => ({
  version: 1, createdAt: 1700000000000,
  profile: { name: 'Old Hand', xp: 1234 },
  stats: { matches: 12, wins: 7, losses: 5, kills: 40, deaths: 20, assists: 15, damage: 30000, healing: 4000, captureSeconds: 400, playSeconds: 2400, streak: 2, bestStreak: 4, ultimates: 20 },
  mastery: { auren: { xp: 500, matches: 6, wins: 4 }, nyriel: { xp: 100, matches: 3, wins: 2 }, thorne: { xp: 40, matches: 3, wins: 1 } },
  history: [{ at: 1700000100000, champion: 'auren', won: true, reason: 'relic', difficulty: 'warrior', kills: 2, deaths: 0, assists: 1, duration: 140, xp: 200, attunement: [100, 10] }],
  achievements: { first_blood: 1700000200000, first_victory: 1700000300000 },
  cosmetics: { owned: ['skin_default', 'trail_none', 'title_awakened', 'skin_gilded'], equipped: { skin: 'skin_gilded', trail: 'trail_none', title: 'title_awakened' } },
  challenges: { dateKey: null, items: [] },
  settings: { muted: true, volume: 0.4, difficulty: 'legend', lastChampion: 'thorne', seenIntro: true },
});

test('save version is 2 and a migration exists from every earlier version', () => {
  assert.equal(SAVE_VERSION, 2);
  const out = migrate(v1Save());
  assert.equal(out.version, 2);
});

test('a first-release (v1) save is migrated without losing anything and gains the new fields', () => {
  const backend = new MockBackend();
  backend.setItem(SAVE_KEY, JSON.stringify(v1Save()));
  const p = prog(backend);
  const d = p.data;
  assert.equal(d.version, 2);
  assert.equal(d.profile.name, 'Old Hand');
  assert.equal(d.profile.xp, 1234);
  assert.equal(d.stats.matches, 12);
  assert.equal(d.mastery.auren.xp, 500);
  assert.equal(d.history.length, 1);
  assert.equal(d.history[0].realm, 'dawnspire', 'old history entries are placed in Dawnspire Reach');
  assert.deepEqual(Object.keys(d.achievements).sort(), ['first_blood', 'first_victory']);
  assert.ok(d.cosmetics.owned.includes('skin_gilded') && d.cosmetics.equipped.skin === 'skin_gilded');
  // existing settings survive; new ones get defaults
  assert.equal(d.settings.muted, true);
  assert.equal(d.settings.volume, 0.4);
  assert.equal(d.settings.difficulty, 'legend');
  assert.equal(d.settings.lastChampion, 'thorne');
  assert.equal(d.settings.sfxVolume, 1);
  assert.equal(d.settings.ambientVolume, 0.6);
  assert.equal(d.settings.tutorialDone, true, 'veterans are not nagged with the tutorial');
  assert.equal(d.settings.quality, 'auto');
  // new champions and realms
  for (const id of PLAYABLE_IDS) assert.deepEqual(Object.keys(d.mastery[id]).sort(), ['matches', 'wins', 'xp'], `${id} mastery`);
  assert.equal(d.mastery.dunmar.xp, 0);
  for (const id of REALM_IDS) assert.equal(d.realms[id].matches, 0);
  assert.deepEqual(d.codex.realms, {});
  // migrated save keeps working and persists as v2
  p.recordMatch(result({ champion: 'dunmar', realm: 'ironhold' }));
  const stored = JSON.parse(backend.getItem(SAVE_KEY));
  assert.equal(stored.version, 2);
  assert.equal(stored.realms.ironhold.matches, 1);
  assert.equal(stored.stats.matches, 13);
});

test('new-player defaults: all seven champions, all seven realms, tutorial pending', () => {
  const d = createDefaultSave();
  assert.deepEqual(Object.keys(d.mastery).sort(), [...PLAYABLE_IDS].sort());
  assert.deepEqual(Object.keys(d.realms).sort(), [...REALM_IDS].sort());
  assert.equal(d.settings.tutorialDone, false);
  assert.equal(d.settings.lastRealm, 'dawnspire');
});

test('recording a match stores realm records, best attunement, history realm and discovers the codex chapter', () => {
  const p = prog();
  assert.equal(p.isRealmDiscovered('cinderfall'), false);
  p.recordMatch(result({ realm: 'cinderfall', attunement: [100, 5] }));
  p.recordMatch(result({ realm: 'cinderfall', won: false, winner: 1, attunement: [40, 100] }));
  const rec = p.realmRecord('cinderfall');
  assert.deepEqual([rec.matches, rec.wins, rec.bestAttunement], [2, 1, 100]);
  assert.equal(p.data.history[0].realm, 'cinderfall');
  assert.equal(p.isRealmDiscovered('cinderfall'), true);
  assert.equal(p.isRealmDiscovered('moonveil'), false);
  assert.equal(p.discoverRealm('moonveil'), true);
  assert.equal(p.discoverRealm('moonveil'), false, 'only newly discovered once');
  assert.equal(p.discoverRealm('not-a-realm'), false);
});

test('mastery works for all seven champions', () => {
  const p = prog();
  for (const id of PLAYABLE_IDS) {
    p.recordMatch(result({ champion: id }));
    assert.equal(p.data.mastery[id].matches, 1, id);
    assert.ok(p.data.mastery[id].xp > 0);
    assert.ok(p.masteryInfo(id).rank >= 1);
  }
  assert.ok(p.data.achievements.sevenfold, 'Sevenfold Oath for playing every champion');
  assert.ok(p.data.achievements.awakened_trio);
  assert.ok(p.data.cosmetics.owned.includes('title_sevenfold') && p.data.cosmetics.owned.includes('trail_tide'));
});

test('realm achievements: three realms -> Realm Walker, seven -> Master of the Seven, and their cosmetics', () => {
  const p = prog();
  for (const realm of REALM_IDS.slice(0, 3)) p.recordMatch(result({ realm }));
  assert.ok(p.data.achievements.realm_walker);
  assert.ok(!p.data.achievements.realm_master);
  assert.ok(p.data.cosmetics.owned.includes('skin_stormglass'));
  for (const realm of REALM_IDS.slice(3)) p.recordMatch(result({ realm }));
  assert.ok(p.data.achievements.realm_master);
  assert.ok(p.data.cosmetics.owned.includes('title_eternal'));
  // losses do not count as wins
  const q = prog();
  for (const realm of REALM_IDS) q.recordMatch(result({ realm, won: false, winner: 1 }));
  assert.ok(!q.data.achievements.realm_walker);
});

test('Not Today / Unbreakable achievements and the realm challenge', () => {
  const p = prog();
  p.recordMatch(result({ revives: 1, damageTaken: 4500 }));
  assert.ok(p.data.achievements.resurrection);
  assert.ok(p.data.achievements.unbreakable);
  const ch = CHALLENGE_POOL.find((c) => c.id === 'ch_realm');
  assert.equal(ch.metric(result({ realm: 'moonveil' })), 1);
  assert.equal(ch.metric(result({ realm: 'dawnspire' })), 0);
  for (const a of ACHIEVEMENTS) assert.ok(a.name && a.desc && typeof a.check === 'function', a.id);
});

test('cosmetics stay purely visual and every unlock condition is satisfiable', () => {
  const ids = new Set(ACHIEVEMENTS.map((a) => a.id));
  for (const c of COSMETICS) {
    if (c.unlock.kind === 'achievement') assert.ok(ids.has(c.unlock.value), `${c.id} -> ${c.unlock.value}`);
    assert.deepEqual(Object.keys(c).filter((k) => ['damage', 'health', 'speed', 'cooldown', 'stats'].includes(k)), [], `${c.id} has no gameplay stats`);
  }
  // identical seeds: cosmetics do not change the simulation
  const run = (cosmetics) => {
    const m = new Match({ playerChampId: 'auren', seed: 77, difficulty: 'warrior', autopilot: true, cosmetics });
    for (let i = 0; i < 60 * 60 && m.state !== 'ended'; i++) { m.update(1 / 60, null); m.events.length = 0; }
    return JSON.stringify([m.time.toFixed(3), m.relic.progress.map((v) => v.toFixed(3)), m.units.map((u) => [u.x.toFixed(2), u.hp.toFixed(2)])]);
  };
  assert.equal(run(null), run({ skinColor: '#ff0000', trailColor: '#00ff00' }));
});

test('export / import round-trips a save and rejects garbage without touching the current one', () => {
  const a = prog();
  a.setName('Exporter');
  a.recordMatch(result({ realm: 'stormcrown', champion: 'zephyra' }));
  const text = a.store.exportText();
  const b = prog();
  assert.deepEqual(b.store.importText('{ nope'), { ok: false, error: b.store.importText('{ nope').error });
  assert.equal(b.data.stats.matches, 0);
  assert.equal(b.store.importText('[]').ok, false);
  assert.equal(b.store.importText(JSON.stringify({ profile: {} })).ok, false);
  assert.equal(b.store.importText(JSON.stringify({ ...JSON.parse(text), version: 99 })).ok, false, 'newer versions are refused');
  assert.equal(b.data.stats.matches, 0, 'still untouched');
  const ok = b.store.importText(text);
  assert.equal(ok.ok, true);
  assert.equal(b.profile.name, 'Exporter');
  assert.equal(b.realmRecord('stormcrown').matches, 1);
  assert.equal(b.data.mastery.zephyra.matches, 1);
  // an exported v1 save can be imported too (and is migrated)
  const c = prog();
  assert.equal(c.store.importText(JSON.stringify(v1Save())).ok, true);
  assert.equal(c.data.version, 2);
  assert.equal(c.profile.xp, 1234);
});

test('backup of the previous save allows recovery after a bad import or corruption', () => {
  const backend = new MockBackend();
  const p = prog(backend);
  p.setName('Keep Me');
  assert.equal(p.store.hasBackup(), false);
  p.store.importText(JSON.stringify(v1Save()));
  assert.equal(p.profile.name, 'Old Hand');
  assert.equal(p.store.hasBackup(), true, 'import keeps the previous save as a backup');
  assert.equal(p.store.restoreBackup().ok, true);
  assert.equal(p.profile.name, 'Keep Me');
  // corruption path
  backend.setItem(SAVE_KEY, '###');
  const q = prog(backend);
  assert.equal(q.data.stats.matches, 0);
  assert.equal(q.store.hasBackup(), true);
  assert.equal(new MockBackend().getItem('x'), null);
});

test('audio / quality settings persist across sessions', () => {
  const backend = new MockBackend();
  const p = prog(backend);
  p.updateSettings({ volume: 0.2, sfxVolume: 0.5, ambientVolume: 0.1, quality: 'low', screenShake: false, lastRealm: 'ironhold', tutorialDone: true });
  const q = prog(backend);
  assert.deepEqual(
    [q.settings.volume, q.settings.sfxVolume, q.settings.ambientVolume, q.settings.quality, q.settings.screenShake, q.settings.lastRealm, q.settings.tutorialDone],
    [0.2, 0.5, 0.1, 'low', false, 'ironhold', true],
  );
});

test('valid-JSON saves with damaged field types are repaired instead of crashing the game', () => {
  const base = createDefaultSave();
  const damaged = {
    profileString: { profile: 'x' },
    profileNull: { profile: null },
    masteryArray: { mastery: [] },
    masteryEntryNull: { mastery: { auren: null, dunmar: 'x' } },
    historyString: { history: 'abc' },
    historyNullEntries: { history: [null, 5, { won: true }] },
    statsNumber: { stats: 5 },
    statsText: { stats: { matches: 'lots', wins: null, kills: -4 } },
    xpText: { profile: { name: 7, xp: 'abc' } },
    cosmeticsBad: { cosmetics: { owned: 'x', equipped: null } },
    realmsBad: { realms: [] },
    codexBad: { codex: 'x' },
    settingsBad: { settings: 7 },
    achievementsArray: { achievements: [] },
  };
  for (const [name, patch] of Object.entries(damaged)) {
    const backend = new MockBackend();
    backend.setItem(SAVE_KEY, JSON.stringify({ ...base, ...patch }));
    const p = prog(backend);
    assert.doesNotThrow(() => p.recordMatch(result({ champion: 'dunmar', realm: 'stormcrown' })), name);
    const d = p.data;
    assert.equal(typeof d.profile.name, 'string', name);
    assert.ok(Number.isFinite(d.profile.xp) && d.profile.xp > 0, name);
    assert.ok(Array.isArray(d.history) && d.history.every((h) => h && typeof h === 'object'), name);
    assert.ok(Array.isArray(d.cosmetics.owned), name);
    assert.ok(d.stats.matches >= 1, name);
    for (const id of PLAYABLE_IDS) assert.ok(Number.isFinite(d.mastery[id].xp), `${name}/${id}`);
    assert.ok(p.levelInfo.level >= 1, name);
  }
});

test('repairing a save keeps well-formed data and a pending daily-challenge date key', () => {
  const backend = new MockBackend();
  const p1 = prog(backend);
  p1.recordMatch(result({ champion: 'ilyra', realm: 'stillwater' }));
  const key = p1.data.challenges.dateKey;
  assert.ok(key, 'challenges were rolled for today');
  const p2 = prog(backend);
  assert.equal(p2.data.challenges.dateKey, key);
  assert.equal(p2.data.mastery.ilyra.matches, 1);
  assert.equal(p2.data.realms.stillwater.matches, 1);
});
