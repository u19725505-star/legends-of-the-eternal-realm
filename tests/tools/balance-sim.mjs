#!/usr/bin/env node
/**
 * Balance and pacing harness: headless AI-vs-AI simulation of Astral Relic matches.
 *
 * NOT part of `npm test`. Run it by hand:
 *   node tests/tools/balance-sim.mjs --seeds 6                       (all realms x all difficulties)
 *   node tests/tools/balance-sim.mjs --seeds 3 --difficulties warrior --realms dawnspire,ironhold
 *   node tests/tools/balance-sim.mjs --seeds 6 --json out.json       (also write records + summary)
 *   node tests/tools/balance-sim.mjs --merge a.json b.json           (re-aggregate shards)
 *   node tests/tools/balance-sim.mjs --help
 *
 * Method: every match uses `autopilot` (the player's slot is also AI-driven), so this measures AI-team balance and
 * pacing, NOT human balance. The game's own `Match` and AI are used unmodified; nothing here changes gameplay.
 * Determinism: every match derives its seed and its team compositions from (base seed, realm, difficulty, index)
 * with the game's `createRng`, so the same arguments always reproduce the same numbers (see --verify).
 *
 * The setup helpers (describeMatch, buildMatch, runMatch, digestOf, statistics helpers) are exported so other tools,
 * for example tests/tools/champion-audit.mjs, reuse exactly the same matches. The CLI only runs when this file is the entry point.
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Match, MATCH_CONFIG } from '../../js/game/match.js';
import { REALMS } from '../../js/data/realms.js';
import { CHAMPIONS, PLAYABLE_IDS, ABILITY_SLOTS } from '../../js/data/champions.js';
import { DIFFICULTIES } from '../../js/data/progression-data.js';
import { createRng } from '../../js/core/util.js';
import { createAI } from '../../js/game/ai.js';

export const DT = 1 / 60;
let CONFIG_OVERRIDE = {}; // set from --config; passed to every Match
export const SLOTS = ['basic', ...ABILITY_SLOTS];
const DIFF_IDS = Object.keys(DIFFICULTIES);
const REALM_IDS = REALMS.map((r) => r.id);

/* ------------------------------ CLI ------------------------------ */

function parseArgs(argv) {
  const o = {
    seeds: 6, baseSeed: 1000, realms: REALM_IDS, difficulties: DIFF_IDS, shard: [0, 1],
    json: null, merge: null, verify: 0, quiet: false, noRecords: false, help: false, legacySides: false, config: {},
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--seeds') o.seeds = Number(next());
    else if (a === '--base-seed') o.baseSeed = Number(next());
    else if (a === '--realms') o.realms = next().split(',').filter(Boolean);
    else if (a === '--difficulties') o.difficulties = next().split(',').filter(Boolean);
    else if (a === '--shard') o.shard = next().split('/').map(Number); // e.g. 1/4 (0-based index / total)
    else if (a === '--json') o.json = next();
    else if (a === '--no-records') o.noRecords = true;
    else if (a === '--legacy-sides') o.legacySides = true;
    else if (a === '--config') {
      for (const kv of next().split(',')) {
        const [k, v] = kv.split('=');
        if (!(k in MATCH_CONFIG) || !Number.isFinite(Number(v))) throw new Error(`Bad --config entry: ${kv} (keys: ${Object.keys(MATCH_CONFIG).join(', ')})`);
        o.config[k] = Number(v);
      }
    }
    else if (a === '--verify') o.verify = Number(next());
    else if (a === '--quiet') o.quiet = true;
    else if (a === '--merge') { o.merge = []; while (argv[i + 1] && !argv[i + 1].startsWith('--')) o.merge.push(next()); }
    else if (a === '--help' || a === '-h') o.help = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  for (const r of o.realms) if (!REALM_IDS.includes(r)) throw new Error(`Unknown realm: ${r}`);
  for (const d of o.difficulties) if (!DIFF_IDS.includes(d)) throw new Error(`Unknown difficulty: ${d}`);
  if (!(o.seeds >= 1)) throw new Error('--seeds must be >= 1');
  if (!o.legacySides && o.seeds % 2) { console.error(`Note: paired side-swap mode needs an even --seeds; rounding ${o.seeds} up to ${o.seeds + 1}.`); o.seeds += 1; }
  if (!(o.shard.length === 2 && o.shard[0] >= 0 && o.shard[0] < o.shard[1])) throw new Error('--shard must be k/n with 0 <= k < n');
  return o;
}

const HELP = `balance-sim: headless AI-vs-AI Relic simulation (outside npm test)
  --seeds N          matches per realm x difficulty cell (default 6)
  --base-seed N      master seed (default 1000)
  --realms a,b       subset of: ${REALM_IDS.join(', ')}
  --difficulties a,b subset of: ${DIFF_IDS.join(', ')}
  --shard k/n        run only every n-th match starting at k (0-based) so shards can run in parallel
  --json FILE        write { meta, summary, records } as JSON
  --no-records       omit per-match records from the JSON
  --config k=v,...   override MATCH_CONFIG values for an experiment without editing the game (e.g. baseCaptureRate=3,idleDecay=0.3)
  --legacy-sides     reproduce the ORIGINAL (Step 1) asymmetric set-up: fixed team-0 roles, shuffled team-1 roles, no swapped pairs
                     (default is the balanced paired design: each seed pair plays the same two compositions on both sides)
  --merge F1 F2 ...  skip simulating; merge the records of shard JSON files and report
  --verify N         re-run the first N matches and confirm identical outcomes (determinism check)
  --quiet            only print the final tables`;

/* --------------------------- simulation --------------------------- */

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}

export const ROLE_SET = ['objective', 'aggressive', 'defensive'];

/**
 * Balanced (paired) descriptor. Cell indices 2k and 2k+1 form a PAIR that shares one seed, two team compositions (A, B),
 * one role assignment and one spawn-slot assignment; in the second half the compositions swap sides. Within a match both
 * teams use the SAME role set and the SAME spawn-slot permutation by slot index, so the only things that differ between
 * team 0 and team 1 are the champions, the side of the arena, and the (game-defined) difficulty scaling of team 1.
 */
export function describePaired(baseSeed, realmId, difficulty, index) {
  const pair = index >> 1;
  const swapped = (index & 1) === 1;
  const seed = (hashStr(`${baseSeed}|${realmId}|${difficulty}|pair${pair}`)) >>> 0;
  const rng = createRng(seed ^ 0x9e3779b9);
  const compA = rng.shuffle(PLAYABLE_IDS).slice(0, 3);
  const compB = rng.shuffle(PLAYABLE_IDS).slice(0, 3); // may overlap compA, as the two real teams may
  const roles = rng.shuffle(ROLE_SET);
  const spawnPerm = rng.shuffle([0, 1, 2]);
  return {
    seed, realmId, difficulty, index, pair, swapped, paired: true, roles, spawnPerm,
    comps: swapped ? [compB, compA] : [compA, compB], // comps[team] = champions on that team, in slot order
    player: (swapped ? compB : compA)[0],
  };
}

/** Deterministic match descriptor for one cell index. */
export function describeMatch(baseSeed, realmId, difficulty, index, legacy = false) {
  if (!legacy) return describePaired(baseSeed, realmId, difficulty, index);
  const seed = (hashStr(`${baseSeed}|${realmId}|${difficulty}|${index}`)) >>> 0;
  const rng = createRng(seed ^ 0x9e3779b9);
  // The player slot rotates through all seven champions so each is evenly represented there.
  const player = PLAYABLE_IDS[(index + hashStr(realmId)) % PLAYABLE_IDS.length];
  const allies = rng.shuffle(PLAYABLE_IDS.filter((id) => id !== player)).slice(0, 2);
  const enemies = rng.shuffle(PLAYABLE_IDS).slice(0, 3); // may overlap the allies, as in the real game
  return { seed, realmId, difficulty, index, player, allies, enemies };
}

export function finiteProblem(m) {
  const bad = (v) => typeof v !== 'number' || !Number.isFinite(v);
  for (const u of m.units) {
    for (const k of ['x', 'y', 'hp', 'maxHp', 'facing', 'speed']) if (bad(u[k])) return `${u.champId}.${k}=${u[k]}`;
    for (const k of Object.keys(u.cd)) if (bad(u.cd[k])) return `${u.champId}.cd.${k}=${u.cd[k]}`;
    if (u.hp > u.maxHp + 1e-6) return `${u.champId}.hp>${'maxHp'} (${u.hp}/${u.maxHp})`;
    if (u.alive && u.hp < 0) return `${u.champId}.hp<0`;
  }
  if (bad(m.relic.progress[0]) || bad(m.relic.progress[1])) return `relic.progress=${m.relic.progress}`;
  if (m.relic.progress[0] < 0 || m.relic.progress[1] < 0 || m.relic.progress[0] > 100.0001 || m.relic.progress[1] > 100.0001) {
    return `relic.progress out of range ${m.relic.progress}`;
  }
  return null;
}

/**
 * Equalises the two sides AFTER the Match is built, using only the game's own createAI and unit fields (no game code is
 * changed): same role per slot index on both teams, same spawn slot per slot index, the same per-slot AI random stream,
 * and the 'player' flag mirrored onto team 1's slot 0 (enemy AI scores/hunts the flagged unit, which otherwise only team 0 has).
 * Difficulty is NOT touched: team 0 uses ally (Warrior) AI and team 1 uses the match difficulty, exactly as the game does.
 */
export function applyBalancedSetup(m, desc) {
  [m.units.slice(0, 3), m.units.slice(3, 6)].forEach((units, team) => units.forEach((u, k) => {
    const diff = team === 0 ? m.difficulties.ally : m.difficulty;
    u.ai = createAI(desc.roles[k], diff, createRng((desc.seed ^ hashStr(`ai-slot-${k}`)) >>> 0));
    const spawn = m.arena.spawns[team][desc.spawnPerm[k]];
    u.spawnIndex = desc.spawnPerm[k];
    u.x = spawn.x;
    u.y = spawn.y;
    u.isPlayer = k === 0;
  }));
}

/** Builds the Match for a descriptor exactly as runMatch does (paired descriptors also get the balanced role/spawn set-up). */
export function buildMatch(desc, config = CONFIG_OVERRIDE) {
  const arena = REALMS.find((r) => r.id === desc.realmId).arena;
  const m = desc.paired
    ? new Match({
      realmId: desc.realmId, arena, playerChampId: desc.comps[0][0], allyChamps: desc.comps[0].slice(1), enemyChamps: desc.comps[1],
      seed: desc.seed, difficulty: desc.difficulty, autopilot: true, config,
    })
    : new Match({
      realmId: desc.realmId, arena, playerChampId: desc.player,
      allyChamps: desc.allies, enemyChamps: desc.enemies, seed: desc.seed, difficulty: desc.difficulty, autopilot: true, config,
    });
  if (desc.paired) applyBalancedSetup(m, desc);
  return m;
}

/**
 * Runs one match to its end and returns the record. `observer` is optional and read-only: `onTick(match)` is called after
 * every update (before the event list is cleared) and `onEnd(match, rec)` once at the end. They must not mutate the match.
 * `onStart(match)` is called once after construction and may adjust the set-up for an experiment (for example clearing the player flag).
 */
export function runMatch(desc, observer = null, config = CONFIG_OVERRIDE) {
  const rec = {
    ...desc, ok: true, error: null, invalid: null, winner: null, reason: null, duration: 0,
    progress: [0, 0], kills: [0, 0], longestContested: 0, longestFrozen: 0, longestNoGain: 0, longestIdle: 0,
    statusSeconds: { idle: 0, contested: 0, att0: 0, att1: 0 }, // simulated seconds the Relic spent in each state
    units: [],
  };
  const unitCasts = new Map(); // unit id -> slot -> count
  let m;
  try {
    m = buildMatch(desc, config);
    if (observer && observer.onStart) observer.onStart(m);
    const cap = Math.ceil((m.config.timeLimit + m.config.countdown + 30) / DT);
    let ticks = 0;
    let contested = 0;
    let frozen = 0;
    let noGain = 0;
    let idle = 0;
    let prev0 = 0;
    let prev1 = 0;
    while (m.state !== 'ended' && ticks++ < cap) {
      m.update(DT, null);
      if (observer && observer.onTick) observer.onTick(m);
      for (const e of m.events) {
        if ((e.type === 'cast' || e.type === 'basic') && e.unit) {
          const slot = e.type === 'basic' ? 'basic' : e.slot;
          if (!unitCasts.has(e.unit.id)) unitCasts.set(e.unit.id, {});
          const c = unitCasts.get(e.unit.id);
          c[slot] = (c[slot] || 0) + 1;
        }
      }
      m.events.length = 0;
      if (m.state !== 'running' && m.state !== 'ended') continue;
      const p0 = m.relic.progress[0];
      const p1 = m.relic.progress[1];
      const d0 = p0 - prev0;
      const d1 = p1 - prev1;
      prev0 = p0; prev1 = p1;
      // contested: both teams inside. frozen: neither meter moved at all. noGain: nobody's meter grew (idle/contested/draining only).
      contested = m.relic.status === 'contested' ? contested + DT : 0;
      frozen = Math.abs(d0) + Math.abs(d1) < 1e-9 ? frozen + DT : 0;
      noGain = d0 <= 1e-9 && d1 <= 1e-9 ? noGain + DT : 0;
      rec.longestContested = Math.max(rec.longestContested, contested);
      rec.longestFrozen = Math.max(rec.longestFrozen, frozen);
      rec.longestNoGain = Math.max(rec.longestNoGain, noGain);
      idle = m.relic.status === 'idle' ? idle + DT : 0;
      rec.longestIdle = Math.max(rec.longestIdle, idle);
      const st = m.relic.status === 'attuning-player' ? 'att0' : m.relic.status === 'attuning-enemy' ? 'att1' : m.relic.status;
      if (st in rec.statusSeconds) rec.statusSeconds[st] += DT;
      if (!rec.invalid && ticks % 30 === 0) { const p = finiteProblem(m); if (p) rec.invalid = `t=${m.time.toFixed(1)} ${p}`; }
    }
    if (!rec.invalid) rec.invalid = finiteProblem(m) ? `final ${finiteProblem(m)}` : null;
    if (m.state !== 'ended') { rec.ok = false; rec.error = 'match did not end within the safety cap'; }
    else {
      rec.winner = m.result.winner;
      rec.reason = m.result.reason;
      rec.duration = Number(m.result.duration.toFixed(2));
    }
    rec.progress = m.relic.progress.map((v) => Number(v.toFixed(3)));
    rec.kills = [m.teamStat(0, 'kills'), m.teamStat(1, 'kills')];
    for (const k of Object.keys(rec.statusSeconds)) rec.statusSeconds[k] = Number(rec.statusSeconds[k].toFixed(2));
    rec.units = m.units.map((u, i) => ({
      champId: u.champId, team: u.team, slot: i % 3, comp: desc.paired ? ((u.team === 0) !== desc.swapped ? 'A' : 'B') : null,
      isPlayerSlot: i % 3 === 0 && (desc.paired || u.team === 0), casts: unitCasts.get(u.id) || {}, kills: u.stats.kills, deaths: u.stats.deaths,
      damage: Math.round(u.stats.damage), healing: Math.round(u.stats.healing), captureSeconds: Number(u.stats.captureSeconds.toFixed(1)),
    }));
    if (observer && observer.onEnd) observer.onEnd(m, rec);
  } catch (err) {
    rec.ok = false;
    rec.error = String(err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err);
  }
  return rec;
}

/** Order-independent fingerprint of the outcomes (so merged shards match a single run). */
export const digestOf = (recs) => {
  const keys = recs.map((r) => `${r.realmId}|${r.difficulty}|${r.index}|${r.winner}|${r.reason}|${r.duration}|${r.progress}|${r.kills}`).sort();
  let h = 0;
  for (const k of keys) h = (Math.imul(h ^ hashStr(k), 16777619)) >>> 0;
  return h.toString(16).padStart(8, '0');
};

/* --------------------------- aggregation --------------------------- */

export const pct = (n, d) => (d ? (100 * n) / d : 0);
export const fmtPct = (n, d) => (d ? `${pct(n, d).toFixed(0)}%` : '-');
export const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
export const quantile = (a, q) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * (s.length - 1) + 0.5))]; };
/** Wilson 95% interval half-width in percentage points, so readers see how noisy a rate is. */
export const ci = (n, d) => {
  if (!d) return 0;
  const z = 1.96; const p = n / d;
  const den = 1 + (z * z) / d;
  return (100 * (z * Math.sqrt((p * (1 - p)) / d + (z * z) / (4 * d * d)))) / den;
};
export const rate = (n, d) => (d ? `${pct(n, d).toFixed(0)}% ±${ci(n, d).toFixed(0)}` : '-');

export function bucket(recs, keyFn) {
  const out = new Map();
  for (const r of recs) { const k = keyFn(r); if (!out.has(k)) out.set(k, []); out.get(k).push(r); }
  return out;
}

function endings(recs) {
  const ok = recs.filter((r) => r.ok);
  const by = (f) => ok.filter(f).length;
  return {
    n: recs.length, errors: recs.length - ok.length,
    relic: by((r) => r.reason === 'relic'), time: by((r) => r.reason === 'time'),
    timeKills: by((r) => r.reason === 'time-kills'), timeDamage: by((r) => r.reason === 'time-damage'),
    team0Wins: by((r) => r.winner === 0),
    durMean: mean(ok.map((r) => r.duration)), durMedian: quantile(ok.map((r) => r.duration), 0.5),
    durMin: ok.length ? Math.min(...ok.map((r) => r.duration)) : 0, durMax: ok.length ? Math.max(...ok.map((r) => r.duration)) : 0,
    contestedMax: ok.length ? Math.max(...ok.map((r) => r.longestContested)) : 0, contestedMean: mean(ok.map((r) => r.longestContested)),
    idleMax: ok.length ? Math.max(...ok.map((r) => r.longestIdle)) : 0,
    status: Object.fromEntries(['idle', 'contested', 'att0', 'att1'].map((k) => [k, mean(ok.map((r) => (r.statusSeconds[k] / Math.max(1, r.duration)) * 100))])),
    timerWinnerProgress: mean(ok.filter((r) => r.reason !== 'relic').map((r) => r.progress[r.winner])),
    timerLoserProgress: mean(ok.filter((r) => r.reason !== 'relic').map((r) => r.progress[1 - r.winner])),
    frozenMax: ok.length ? Math.max(...ok.map((r) => r.longestFrozen)) : 0, frozenMean: mean(ok.map((r) => r.longestFrozen)),
    noGainMax: ok.length ? Math.max(...ok.map((r) => r.longestNoGain)) : 0, noGainMean: mean(ok.map((r) => r.longestNoGain)),
    invalid: ok.filter((r) => r.invalid).length,
  };
}

function champStats(recs) {
  const out = {};
  for (const id of PLAYABLE_IDS) out[id] = { n: 0, wins: 0, excess: 0, side0: [0, 0], side1: [0, 0], playerSlot: [0, 0], kills: 0, deaths: 0, damage: 0, healing: 0, capture: 0 };
  const okRecs = recs.filter((x) => x.ok);
  const b0 = okRecs.length ? okRecs.filter((r) => r.winner === 0).length / okRecs.length : 0.5; // team-0 baseline in this sample
  for (const r of okRecs) {
    for (const u of r.units) {
      const s = out[u.champId];
      const won = u.team === r.winner;
      s.n++; if (won) s.wins++;
      s.excess += (won ? 1 : 0) - (u.team === 0 ? b0 : 1 - b0); // win minus what the side alone predicts
      const side = u.team === 0 ? s.side0 : s.side1;
      side[1]++; if (won) side[0]++;
      if (u.isPlayerSlot) { s.playerSlot[1]++; if (won) s.playerSlot[0]++; }
      s.kills += u.kills; s.deaths += u.deaths; s.damage += u.damage; s.healing += u.healing; s.capture += u.captureSeconds;
    }
  }
  return out;
}

function castTable(recs) {
  const ok = recs.filter((r) => r.ok);
  const out = {};
  for (const id of PLAYABLE_IDS) {
    out[id] = { appearances: 0, totals: Object.fromEntries(SLOTS.map((s) => [s, 0])), matchesWith: Object.fromEntries(SLOTS.map((s) => [s, 0])) };
  }
  for (const r of ok) {
    for (const u of r.units) {
      out[u.champId].appearances++;
      for (const s of SLOTS) { out[u.champId].totals[s] += u.casts[s] || 0; if (u.casts[s]) out[u.champId].matchesWith[s]++; }
    }
  }
  return out;
}

/**
 * Side-swap analysis over complete pairs (both halves ok). Per pair c = number of halves won by TEAM 0 (0, 1 or 2):
 * c=2 team 0 won both halves (the side/position decided it), c=0 team 1 won both, c=1 the same composition won both halves
 * (the champions decided it). Team-0 win rate = mean(c)/2 with a cluster-robust 95% interval (pairs are the independent units).
 */
function pairedSide(recs) {
  const groups = new Map();
  for (const r of recs) {
    if (!r.paired || !r.ok) continue;
    const k = `${r.realmId}|${r.difficulty}|${r.pair}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const cs = [];
  for (const g of groups.values()) if (g.length === 2) cs.push(g.reduce((s, r) => s + (r.winner === 0 ? 1 : 0), 0));
  const n = cs.length;
  if (!n) return { pairs: 0 };
  const xs = cs.map((c) => c / 2);
  const mu = mean(xs);
  const sd = n > 1 ? Math.sqrt(xs.reduce((s, v) => s + (v - mu) ** 2, 0) / (n - 1)) : 0;
  return {
    pairs: n, team0Both: cs.filter((c) => c === 2).length, team1Both: cs.filter((c) => c === 0).length, sameCompBoth: cs.filter((c) => c === 1).length,
    team0Rate: 100 * mu, ciHalf: 100 * 1.96 * (sd / Math.sqrt(n)),
  };
}

function summarise(recs, meta) {
  const warrior = recs.filter((r) => r.difficulty === 'warrior');
  return {
    meta,
    paired: {
      byDifficulty: Object.fromEntries([...bucket(recs, (r) => r.difficulty)].map(([k, v]) => [k, pairedSide(v)])),
      warriorByRealm: Object.fromEntries([...bucket(warrior, (r) => r.realmId)].map(([k, v]) => [k, pairedSide(v)])),
    },
    overall: endings(recs),
    byRealm: Object.fromEntries([...bucket(recs, (r) => r.realmId)].map(([k, v]) => [k, endings(v)])),
    byDifficulty: Object.fromEntries([...bucket(recs, (r) => r.difficulty)].map(([k, v]) => [k, endings(v)])),
    byRealmDifficulty: Object.fromEntries([...bucket(recs, (r) => `${r.realmId}/${r.difficulty}`)].map(([k, v]) => [k, endings(v)])),
    champsWarrior: champStats(warrior),
    champsAll: champStats(recs),
    champsByDifficulty: Object.fromEntries([...bucket(recs, (r) => r.difficulty)].map(([k, v]) => [k, champStats(v)])),
    casts: castTable(recs),
    digest: digestOf(recs),
  };
}

/* ----------------------------- reporting ----------------------------- */

export const pad = (v, w, left = false) => (left ? String(v).padStart(w) : String(v).padEnd(w));
export function table(headers, rows, aligns = []) {
  const widths = headers.map((h, i) => Math.max(String(h).length, ...rows.map((r) => String(r[i]).length)));
  const line = (cells) => cells.map((c, i) => pad(c, widths[i], aligns[i] === 'r')).join('  ');
  return [line(headers), line(widths.map((w) => '-'.repeat(w))), ...rows.map(line)].join('\n');
}
export const sec = (t) => `\n=== ${t} ===`;

function endingRow(label, e) {
  return [
    label, e.n, fmtPct(e.relic, e.n), fmtPct(e.time + e.timeKills + e.timeDamage, e.n),
    `${e.time}/${e.timeKills}/${e.timeDamage}`, rate(e.team0Wins, e.n),
    e.durMean.toFixed(0), e.durMedian.toFixed(0), `${e.durMin.toFixed(0)}-${e.durMax.toFixed(0)}`,
    e.contestedMax.toFixed(1), e.frozenMax.toFixed(1), e.noGainMax.toFixed(1), e.idleMax.toFixed(1),
    `${e.status.contested.toFixed(0)}/${e.status.idle.toFixed(0)}/${e.status.att0.toFixed(0)}/${e.status.att1.toFixed(0)}`,
    Number.isNaN(e.timerWinnerProgress) ? '-' : `${e.timerWinnerProgress.toFixed(0)}/${e.timerLoserProgress.toFixed(0)}`,
    e.invalid + e.errors,
  ];
}
const ENDING_HEAD = ['group', 'n', 'relic%', 'timer%', 'time/kills/dmg', 'team0 win% ±95CI', 'dur mean', 'median', 'min-max', 'maxContest s', 'maxFrozen s', 'maxNoGain s', 'maxIdle s', 'time% cont/idle/t0/t1', 'timer-end meter win/lose', 'bad'];
const ENDING_ALIGN = ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r'];

function report(recs, S, opts) {
  const L = [];
  const ok = recs.filter((r) => r.ok);
  L.push(sec('METHODOLOGY'));
  L.push(`Matches simulated: ${recs.length} (errors/non-terminating: ${recs.length - ok.length}). Digest of outcomes: ${S.digest}`);
  L.push(`Realms: ${S.meta.realms.join(', ')}`);
  L.push(`Difficulties: ${S.meta.difficulties.join(', ')}; seeds per realm x difficulty cell: ${S.meta.seedsPerCell}; base seed: ${S.meta.baseSeed}`);
  L.push(`Design: ${S.meta.design || 'legacy-sides'}.`);
  if (S.meta.design === 'balanced-pairs') {
    L.push('Every match: 3v3, fixed 1/60 s step, autopilot (the player slot is AI-driven). Matches come in PAIRS that share one seed: two compositions A and B');
    L.push('(3 distinct champions each, drawn from the roster; A and B may overlap) play once as A=team0/B=team1 and once swapped. Both teams in a match use the SAME');
    L.push('role per slot index (a shuffle of objective/aggressive/defensive), the SAME spawn-slot per slot index, the same per-slot AI random stream, and the player flag');
    L.push('(which enemy AI prioritises) is mirrored onto team 1 slot 0. Roles/spawns are applied after Match construction with the game\'s own createAI; no game code changed.');
  } else {
    L.push('LEGACY set-up (Step 1 baseline): player champion rotated across all 7, 2 allies and 3 enemies drawn at random; team 0 roles fixed, team 1 shuffled; no swapped pairs.');
  }
  L.push('Difficulty scales ONLY the enemy team (health, damage, AI reaction/aim/ability rate); allies always use Warrior AI.');
  L.push('Team 0 = player side; team 1 = Hollow Court. "timer%" = matches ending on the 6:00 clock (reasons: time / time-kills / time-damage).');
  L.push('frozen = neither Relic meter changed; contested = both teams inside; noGain = nobody\'s meter grew. Longest stretch per match, then max over matches.');
  L.push('Win rates show a Wilson 95% interval in percentage points: with small n treat differences inside the interval as noise.');
  L.push('This measures AI-team balance, not human balance. No human, browser or device was involved.');
  L.push(`MATCH_CONFIG: ${JSON.stringify({ ...MATCH_CONFIG, ...(S.meta.configOverride || {}) })}${Object.keys(S.meta.configOverride || {}).length ? `  (experiment override ${JSON.stringify(S.meta.configOverride)} on top of the game's ${JSON.stringify(MATCH_CONFIG)})` : ''}`);
  L.push(`DIFFICULTIES (enemy only): ${Object.values(DIFFICULTIES).map((d) => `${d.id}{hp x${d.health}, dmg x${d.damage}, react ${d.react}, aimErr ${d.aimError}, abilityRate ${d.abilityRate}}`).join(' ')}`);

  L.push(sec('1. RELIC CAPTURE vs TIMER ENDINGS, DURATION, FROZEN RELIC (overall / per realm / per difficulty)'));
  L.push(table(ENDING_HEAD, [endingRow('ALL', S.overall)], ENDING_ALIGN));

  L.push(sec('2. BY REALM (all difficulties pooled)'));
  L.push(table(ENDING_HEAD, Object.entries(S.byRealm).map(([k, v]) => endingRow(k, v)), ENDING_ALIGN));

  L.push(sec('3. BY DIFFICULTY (all realms pooled)'));
  L.push(table(ENDING_HEAD, Object.entries(S.byDifficulty).map(([k, v]) => endingRow(k, v)), ENDING_ALIGN));

  L.push(sec('3b. REALM x DIFFICULTY cells'));
  L.push(table(ENDING_HEAD, Object.entries(S.byRealmDifficulty).map(([k, v]) => endingRow(k, v)), ENDING_ALIGN));

  const champRows = (stats) => PLAYABLE_IDS.map((id) => {
    const s = stats[id];
    const per = (v) => (s.n ? (v / s.n).toFixed(1) : '-');
    const adj = s.n ? `${(s.excess >= 0 ? '+' : '')}${((100 * s.excess) / s.n).toFixed(0)}pp` : '-';
    return [CHAMPIONS[id].name, CHAMPIONS[id].role || '', s.n, rate(s.wins, s.n), adj, rate(s.side0[0], s.side0[1]), rate(s.side1[0], s.side1[1]), rate(s.playerSlot[0], s.playerSlot[1]), per(s.kills), per(s.deaths), per(s.damage), per(s.healing), per(s.capture)];
  });
  const CH_HEAD = ['champion', 'role', 'appearances', 'win% ±CI', 'vs side baseline', 'as team0', 'as team1', 'player slot', 'kills', 'deaths', 'damage', 'healing', 'capture s'];
  const CH_ALIGN = ['l', 'l', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r', 'r'];
  L.push(sec('4a. CHAMPION WIN RATE PER APPEARANCE, WARRIOR ONLY (no difficulty buff on either side; the cleanest balance view)'));
  L.push(table(CH_HEAD, champRows(S.champsWarrior), CH_ALIGN));
  L.push('("vs side baseline" = mean(win - expected win for that side alone), in percentage points, which removes the team-0/team-1 asymmetry (see section 8). kills/deaths/damage/healing/capture are per appearance.)');
  L.push(sec('4b. CHAMPION WIN RATE PER APPEARANCE, ALL DIFFICULTIES POOLED (enemy buff/nerf confounds this: Legend enemies are tougher, Initiate easier)'));
  L.push(table(CH_HEAD, champRows(S.champsAll), CH_ALIGN));
  for (const d of S.meta.difficulties) {
    L.push(sec(`4c. CHAMPION WIN RATE, ${d.toUpperCase()} ONLY`));
    L.push(table(CH_HEAD, champRows(S.champsByDifficulty[d]), CH_ALIGN));
  }

  L.push(sec('5. ABILITY CAST COUNTS (total casts over all matches; per-appearance mean in brackets; "never" = zero casts in all matches)'));
  const castRows = PLAYABLE_IDS.map((id) => {
    const c = S.casts[id];
    const cells = SLOTS.map((s) => {
      const tot = c.totals[s];
      const per = c.appearances ? tot / c.appearances : 0;
      return tot === 0 ? 'NEVER' : `${tot} (${per.toFixed(1)})`;
    });
    return [CHAMPIONS[id].name, c.appearances, ...cells];
  });
  L.push(table(['champion', 'appearances', ...SLOTS], castRows, ['l', 'r', ...SLOTS.map(() => 'r')]));
  L.push('Ability names: ' + PLAYABLE_IDS.map((id) => `${CHAMPIONS[id].name}[${ABILITY_SLOTS.map((s) => `${s}=${CHAMPIONS[id].abilities[s].name}`).join(', ')}]`).join('; '));
  L.push(sec('5b. SHARE OF APPEARANCES IN WHICH EACH SLOT WAS CAST AT LEAST ONCE'));
  L.push(table(['champion', ...SLOTS], PLAYABLE_IDS.map((id) => {
    const c = S.casts[id];
    return [CHAMPIONS[id].name, ...SLOTS.map((s) => fmtPct(c.matchesWith[s], c.appearances))];
  }), ['l', ...SLOTS.map(() => 'r')]));
  L.push('(Counted per unit: the denominator is every appearance of that champion; a champion on both teams in one match counts as two appearances.)');

  L.push(sec('6. FROZEN RELIC, LONGEST STRETCHES'));
  const worst = (key, n = 5) => [...ok].sort((a, b) => b[key] - a[key]).slice(0, n)
    .map((r) => `${r[key].toFixed(1)} s  ${r.realmId}/${r.difficulty}#${r.index} seed=${r.seed} (${r.reason} t=${r.duration}s p=${r.progress.map((v) => v.toFixed(0))})`);
  L.push(`Longest frozen (neither meter changed):\n  ${worst('longestFrozen').join('\n  ')}`);
  L.push(`Longest contested (both teams in circle):\n  ${worst('longestContested').join('\n  ')}`);
  L.push(`Longest no-gain (nobody's meter grew):\n  ${worst('longestNoGain').join('\n  ')}`);
  const fz = ok.map((r) => r.longestFrozen);
  L.push(`Distribution of per-match longest frozen stretch: median ${quantile(fz, 0.5).toFixed(1)} s, p90 ${quantile(fz, 0.9).toFixed(1)} s, p99 ${quantile(fz, 0.99).toFixed(1)} s, max ${Math.max(0, ...fz).toFixed(1)} s`);
  const ng = ok.map((r) => r.longestNoGain);
  L.push(`Distribution of per-match longest no-gain stretch: median ${quantile(ng, 0.5).toFixed(1)} s, p90 ${quantile(ng, 0.9).toFixed(1)} s, p99 ${quantile(ng, 0.99).toFixed(1)} s, max ${Math.max(0, ...ng).toFixed(1)} s`);

  L.push(sec('7. INVALID STATES AND ERRORS'));
  const bad = recs.filter((r) => r.invalid || !r.ok);
  if (!bad.length) L.push(`None: ${ok.length}/${recs.length} matches ended normally; no NaN/Infinity/out-of-range unit or Relic state detected (checked every 0.5 s of simulated time and at the end).`);
  else for (const r of bad) L.push(`${r.realmId}/${r.difficulty}#${r.index} seed=${r.seed}: ${r.error || r.invalid}`);

  if (S.meta.design === 'balanced-pairs') {
    L.push(sec('8. SIDE-SWAP (PAIRED) ANALYSIS: is the setup fair between team 0 and team 1?'));
    const prow = (label, p) => (p.pairs
      ? [label, p.pairs, `${p.team0Rate.toFixed(0)}% ±${p.ciHalf.toFixed(0)}`, `${p.team0Both} (${fmtPct(p.team0Both, p.pairs)})`, `${p.team1Both} (${fmtPct(p.team1Both, p.pairs)})`, `${p.sameCompBoth} (${fmtPct(p.sameCompBoth, p.pairs)})`]
      : [label, 0, '-', '-', '-', '-']);
    const PH = ['group', 'pairs', 'team0 win% (pair-level ±95CI)', 'team0 won both halves', 'team1 won both halves', 'same composition won both'];
    L.push(table(PH, [...Object.entries(S.paired.byDifficulty).map(([k, v]) => prow(`difficulty ${k}`, v)), ...Object.entries(S.paired.warriorByRealm).map(([k, v]) => prow(`warrior ${k}`, v))], ['l', 'r', 'r', 'r', 'r', 'r']));
    L.push('Fair side-balance at equal difficulty (warrior) means team0 win% ~50% and team0-both ~ team1-both. "same composition won both" = the champions decided the pair, not the side.');
    L.push('At initiate/legend only team 1 is scaled by the game (health, damage, AI), so team 0 win% there measures difficulty strength, not fairness.');
    L.push(sec('8b. REMAINING CONFOUNDS (not changed)'));
    L.push('Game code (not touched here) still treats team 0 as the player side: arena obstacles/terrain may not be mirror-symmetric, tie-breaks favour team 0 on an exact damage tie (never observed), and Moonveil/Verdant etc. hazards are placed once for the arena.');
    L.push('Difficulty scales only team 1 by design. The player slot is AI-driven, so human play is not represented.');
  } else {
    L.push(sec('8. KNOWN CONFOUNDS IN THE SETUP (legacy design)'));
    L.push('Team 0 (player side) and team 1 differ even at Warrior with equal stats: team 0 roles are fixed (player/autopilot = objective, ally 1 = objective, ally 2 = defensive) while team 1 roles are a shuffle of objective/aggressive/defensive; spawn points also differ per side; only team 0 has the "player" unit that enemy AI hunts.');
    L.push('So raw win% mixes champion strength with side/role effects; use "vs side baseline" and the per-side columns. Difficulty changes ONLY team 1, so team-0 win% by difficulty measures difficulty strength, not fairness.');
    L.push('The player slot is AI-driven (objective role, Warrior AI), so human play is not represented.');
  }

  L.push(sec('9. SAMPLE SIZES'));
  L.push(`Total matches ${recs.length}; per realm ${[...bucket(recs, (r) => r.realmId)].map(([k, v]) => `${k}=${v.length}`).join(' ')}`);
  L.push(`Per difficulty ${[...bucket(recs, (r) => r.difficulty)].map(([k, v]) => `${k}=${v.length}`).join(' ')}`);
  L.push(`Champion appearances (warrior) ${PLAYABLE_IDS.map((id) => `${id}=${S.champsWarrior[id].n}`).join(' ')}`);
  if (opts && opts.elapsed) L.push(`Wall time: ${opts.elapsed.toFixed(1)} s`);
  return L.join('\n');
}

/* ------------------------------- main ------------------------------- */

export function gitInfo() {
  try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'unknown'; }
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(HELP); return; }
  const t0 = Date.now();
  let recs = [];
  let meta;
  if (o.merge) {
    let first = null;
    for (const f of o.merge) {
      const j = JSON.parse(readFileSync(f, 'utf8'));
      if (!j.records) throw new Error(`${f} has no records (was it written with --no-records?)`);
      recs.push(...j.records);
      first ||= j.meta;
    }
    const seen = new Set();
    recs = recs.filter((r) => { const k = `${r.realmId}|${r.difficulty}|${r.index}`; if (seen.has(k)) return false; seen.add(k); return true; });
    meta = { ...first, merged: o.merge };
  } else {
    CONFIG_OVERRIDE = o.config;
    const jobs = [];
    for (const realmId of o.realms) for (const difficulty of o.difficulties) for (let i = 0; i < o.seeds; i++) jobs.push(describeMatch(o.baseSeed, realmId, difficulty, i, o.legacySides));
    const mine = jobs.filter((_, i) => i % o.shard[1] === o.shard[0]);
    meta = {
      commit: gitInfo(), node: process.version, baseSeed: o.baseSeed, seedsPerCell: o.seeds, realms: o.realms, difficulties: o.difficulties,
      shard: o.shard, timeStep: DT, matchConfig: { ...MATCH_CONFIG, ...o.config }, configOverride: o.config, generated: new Date().toISOString(),
      design: o.legacySides ? 'legacy-sides' : 'balanced-pairs',
    };
    if (!o.quiet) console.error(`Simulating ${mine.length} matches (${o.realms.length} realms x ${o.difficulties.length} difficulties x ${o.seeds} seeds, shard ${o.shard.join('/')})...`);
    let done = 0;
    for (const d of mine) {
      recs.push(runMatch(d));
      done++;
      if (!o.quiet && (done % 25 === 0 || done === mine.length)) console.error(`  ${done}/${mine.length} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
    if (o.verify > 0) {
      const n = Math.min(o.verify, recs.length);
      const again = mine.slice(0, n).map((d) => runMatch(d));
      const same = digestOf(again) === digestOf(recs.slice(0, n))
        && again.every((r, i) => JSON.stringify(r.units) === JSON.stringify(recs[i].units) && JSON.stringify(r.statusSeconds) === JSON.stringify(recs[i].statusSeconds));
      console.log(`DETERMINISM CHECK: re-ran ${n} matches -> ${same ? 'IDENTICAL outcomes and cast counts' : 'MISMATCH (simulation is not deterministic!)'}`);
      if (!same) process.exitCode = 2;
    }
  }
  const S = summarise(recs, meta);
  console.log(report(recs, S, { elapsed: (Date.now() - t0) / 1000 }));
  if (o.json) {
    writeFileSync(o.json, JSON.stringify({ meta, summary: S, records: o.noRecords ? undefined : recs }));
    console.error(`Wrote ${o.json}`);
  }
  if (recs.some((r) => !r.ok || r.invalid)) process.exitCode = process.exitCode || 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
