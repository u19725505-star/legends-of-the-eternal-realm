#!/usr/bin/env node
/**
 * Progression pacing simulation. READ-ONLY and NOT part of `npm test`.
 * Plays N real AI-driven matches (player slot on autopilot, champions and realms rotated, Warrior difficulty by default), feeds every
 * result into the real Progression system (in-memory save), three matches per simulated day, and reports how quickly levels, mastery,
 * achievements, daily challenges and cosmetics are earned. An autopilot "player" is not a human: use it for pacing, not skill.
 *   node tests/tools/progression-sim.mjs [--matches 150] [--per-day 3] [--difficulty warrior] [--seed 77]
 */
import { SaveStore } from '../../js/core/storage.js';
import { Progression, createDefaultSave, levelFromXp } from '../../js/systems/progression.js';
import { ACHIEVEMENTS, COSMETICS, CHALLENGE_POOL } from '../../js/data/progression-data.js';
import { PLAYABLE_IDS } from '../../js/data/champions.js';
import { REALMS } from '../../js/data/realms.js';
import { Match } from '../../js/game/match.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const N = Number(opt('--matches', 150));
const PER_DAY = Number(opt('--per-day', 3));
const DIFF = opt('--difficulty', 'warrior');
const SEED = Number(opt('--seed', 77));

class Mem { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const prog = new Progression(new SaveStore(createDefaultSave, new Mem()));
const day0 = new Date('2026-01-01T12:00:00Z').getTime();

const milestones = [1, 5, 10, 25, 50, 100, 150, 250];
const rows = [];
let wins = 0;
let chDone = 0;
let chOffered = 0;
const unlocked = [];
for (let i = 0; i < N; i++) {
  const champ = PLAYABLE_IDS[i % PLAYABLE_IDS.length];
  const realm = REALMS[(i * 3) % REALMS.length];
  const m = new Match({ arena: realm.arena, playerChampId: champ, seed: SEED + i, difficulty: DIFF, autopilot: true });
  let guard = 0;
  while (m.state !== 'ended' && guard++ < 60 * 400) m.update(1 / 60, null);
  const r = { ...m.result, champion: champ, realm: realm.id, difficulty: DIFF };
  const now = new Date(day0 + Math.floor(i / PER_DAY) * 86400000);
  const before = prog.data.challenges.items.length;
  const s = prog.recordMatch(r, now);
  if (r.won) wins++;
  chDone += s.completedChallenges.length;
  for (const a of s.newAchievements) unlocked.push([i + 1, a.name]);
  for (const c of s.newCosmetics || []) unlocked.push([i + 1, `cosmetic: ${c.name || c.id}`]);
  if (milestones.includes(i + 1)) rows.push({ n: i + 1, level: levelFromXp(prog.data.profile.xp).level, xp: prog.data.profile.xp, ach: Object.keys(prog.data.achievements).length, wins });
  void before;
}
const days = Math.ceil(N / PER_DAY);
chOffered = days * 3;
console.log(`PROGRESSION PACING: ${N} AI-driven matches (${DIFF}, base seed ${SEED}), ${PER_DAY} matches per simulated day = ${days} days. Autopilot player, not a human.`);
console.log(`win rate ${(100 * wins / N).toFixed(0)}%, total XP ${prog.data.profile.xp}, level ${levelFromXp(prog.data.profile.xp).level}`);
console.log('\nmatches  level   XP     achievements  wins');
for (const r of rows) console.log(`${String(r.n).padStart(7)}  ${String(r.level).padStart(5)}  ${String(r.xp).padStart(5)}  ${String(r.ach).padStart(6)}/${ACHIEVEMENTS.length}      ${r.wins}`);
console.log(`\nDaily challenges: completed ${chDone} of about ${chOffered} offered (${(100 * chDone / chOffered).toFixed(0)}%); pool of ${CHALLENGE_POOL.length}.`);
console.log(`Achievements unlocked: ${Object.keys(prog.data.achievements).length} of ${ACHIEVEMENTS.length}. Not yet unlocked:`);
for (const a of ACHIEVEMENTS) if (!prog.data.achievements[a.id]) console.log(`  - ${a.name}: ${a.desc}`);
console.log(`Cosmetics owned: ${prog.data.cosmetics.owned.length} of ${COSMETICS.length}.`);
const mastery = PLAYABLE_IDS.map((c) => `${c} r${prog.masteryInfo(c).rank}`).join(', ');
console.log(`Champion mastery ranks: ${mastery}`);
console.log('\nUnlock timeline (match number: item):');
console.log(unlocked.map(([n, name]) => `${n}: ${name}`).join('\n'));
