#!/usr/bin/env node
/**
 * Champion audit harness (Step 3). NOT part of `npm test`. It changes no game code and no game value: it only OBSERVES matches
 * built by tests/tools/balance-sim.mjs (same descriptors, same paired design, same digest).
 *
 *   node tests/tools/champion-audit.mjs --e0 [--e0-seeds 30] [--config k=v] [--expect cb624939]     validate the instrumentation
 *   node tests/tools/champion-audit.mjs --run --label e1 --base-seed 1000 --pairs 86 --out FILE       E1 paired Warrior run (pairs per realm)
 *   node tests/tools/champion-audit.mjs --run --label e2-objective --forced-role objective ...        E2 forced-role variant
 *   node tests/tools/champion-audit.mjs --run --label e3 --design swap --bases 40 ...                 E3 counterfactual champion swap
 *   node tests/tools/champion-audit.mjs --run --label e7 --no-player-flag ...                         E7 player-flag variant
 *   node tests/tools/champion-audit.mjs --run --label e8 --difficulty legend ...                      E8 Legend sanity run
 *   node tests/tools/champion-audit.mjs --analyze FILE FILE ...                                       tables from raw run files (.json or .json.gz; shards merge)
 *
 * Exactness of each measurement (printed again in the report):
 *   EXACT       counts and amounts read directly from the game's own events and unit stats (casts, basic-attack damage, burn damage,
 *               zone damage, effective healing, shield granted, circle time by position, alive time).
 *   EXACT*      ability damage that lands in the SAME tick as its cast event (instant effects, dashes' first contact): tied to the slot by event order.
 *   APPROXIMATE ability damage that lands later (projectiles, delayed zones, channels): credited to the unit's most recent ability cast within 12 s;
 *               shield absorbed/expired (shields carry no owner, a FIFO ledger mirrors the game's shield array); crowd-control seconds (credited via
 *               the status `src`, sampled once per 1/60 s tick); relic gain/drain share (split equally among the team's champions in the circle).
 *   UNAVAILABLE overheal (the heal event carries only the gained amount), damage per ability for effects with no source, hit rate for basic attacks.
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { CHAMPIONS, PLAYABLE_IDS, ABILITY_SLOTS } from '../../js/data/champions.js';
import { REALMS } from '../../js/data/realms.js';
import { MATCH_CONFIG } from '../../js/game/match.js';
import { totalShield } from '../../js/game/combat.js';
import { DIFFICULTIES } from '../../js/data/progression-data.js';
import { DT, SLOTS, describeMatch, runMatch, digestOf, mean, table, sec, gitInfo } from './balance-sim.mjs';

const CC_TYPES = ['stun', 'root', 'slow', 'chilled', 'shocked'];
const DMG_BUCKETS = [...SLOTS, 'burn', 'zone', 'other', 'unattributed'];
const ATTRIB_WINDOW = 12; // seconds a delayed projectile/zone/channel hit is still credited to the unit's last ability cast
const REALM_IDS = REALMS.map((r) => r.id);
const NAME = (id) => CHAMPIONS[id].name;
const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
const r2 = (v) => Math.round(v * 100) / 100;
const roundObj = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r2(v)]));

/* ------------------------------------------------------------------ */
/* Read-only observer                                                   */
/* ------------------------------------------------------------------ */

export function createObserver(opts = {}) {
  const per = new Map(); // unit id -> accumulators
  const units = new Map(); // unit id -> unit
  const ledger = new Map(); // target id -> [{ src, amount }] FIFO mirror of target.shields
  const lastCast = new Map(); // unit id -> { slot, t }
  const castLog = new Map(); // unit id -> { slot: [{ t, hit }] }
  const recon = { dmgEvents: 0, healEvents: 0, shieldEvents: 0, envDamage: 0 };
  const unknownCC = zeros(CC_TYPES);
  let prevP = [0, 0];
  let runSec = 0;

  const init = (m) => {
    for (const u of m.units) {
      units.set(u.id, u);
      castLog.set(u.id, {});
      per.set(u.id, {
        aliveSec: 0, circleSec: 0, firstDeath: null, dmg: zeros(DMG_BUCKETS), dmgSame: zeros(SLOTS), hits: zeros(SLOTS),
        shieldGranted: 0, shieldSelf: 0, shieldAbsorbed: 0, shieldExpired: 0, healEff: 0, healSelf: 0,
        cc: zeros(CC_TYPES), gain: 0, drain: 0, env: 0,
      });
    }
  };

  const attribute = (u, slot, list, same) => {
    const d = per.get(u.id);
    const log = castLog.get(u.id)[slot];
    if (log && log.length) log[log.length - 1].hit = true;
    for (const ev of list) {
      d.dmg[slot] += ev;
      if (same) d.dmgSame[slot] += ev;
      d.hits[slot] += 1;
    }
  };

  const consume = (target, absorbed) => {
    const list = ledger.get(target.id);
    if (!list) return;
    let rem = absorbed;
    while (rem > 1e-9 && list.length) {
      const e = list[0];
      const take = Math.min(e.amount, rem);
      e.amount -= take;
      rem -= take;
      if (e.src) per.get(e.src.id).shieldAbsorbed += take;
      if (e.amount <= 1e-9) list.shift();
    }
  };

  return {
    onStart(m) { if (opts.noPlayerFlag) for (const u of m.units) u.isPlayer = false; },
    onTick(m) {
      if (!per.size) init(m);
      const pend = new Map();
      for (const e of m.events) {
        if (e.type === 'damage') {
          if (e.absorbed > 0) consume(e.target, e.absorbed);
          if (!e.src) { per.get(e.target.id).env += e.amount; recon.envDamage += e.amount; continue; }
          recon.dmgEvents += e.amount;
          const d = per.get(e.src.id);
          if (e.kind === 'basic') d.dmg.basic += e.amount;
          else if (e.kind === 'burn') d.dmg.burn += e.amount;
          else if (e.kind === 'zone') d.dmg.zone += e.amount;
          else if (e.kind === 'ability') { if (!pend.has(e.src.id)) pend.set(e.src.id, []); pend.get(e.src.id).push(e.amount); }
          else d.dmg.other += e.amount;
        } else if (e.type === 'cast' && ABILITY_SLOTS.includes(e.slot)) {
          const list = pend.get(e.unit.id);
          const log = castLog.get(e.unit.id);
          (log[e.slot] ||= []).push({ t: m.time, hit: false });
          if (list) { attribute(e.unit, e.slot, list, true); pend.delete(e.unit.id); }
          lastCast.set(e.unit.id, { slot: e.slot, t: m.time });
        } else if (e.type === 'heal') {
          if (e.src) {
            const d = per.get(e.src.id);
            d.healEff += e.amount;
            if (e.src === e.target) d.healSelf += e.amount;
            recon.healEvents += e.amount;
          }
        } else if (e.type === 'shield') {
          if (!ledger.has(e.target.id)) ledger.set(e.target.id, []);
          ledger.get(e.target.id).push({ src: e.src || null, amount: e.amount });
          if (e.src) {
            const d = per.get(e.src.id);
            d.shieldGranted += e.amount;
            if (e.src === e.target) d.shieldSelf += e.amount;
            recon.shieldEvents += e.amount;
          }
        } else if (e.type === 'death') {
          const d = per.get(e.unit.id);
          if (d.firstDeath === null) d.firstDeath = m.time;
          ledger.delete(e.unit.id);
        }
      }
      for (const [id, list] of pend) { // damage that did not land in the same tick as a cast of this unit
        const u = units.get(id);
        const lc = lastCast.get(id);
        if (lc && m.time - lc.t <= ATTRIB_WINDOW) attribute(u, lc.slot, list, false);
        else for (const v of list) per.get(id).dmg.unattributed += v;
      }
      // shields that expired unused: the ledger may not hold more than the unit really has
      for (const [id, list] of ledger) {
        const u = units.get(id);
        let total = 0;
        for (const e of list) total += e.amount;
        let excess = total - (u.alive ? totalShield(u) : 0);
        while (excess > 0.5 && list.length) {
          const e = list[0];
          const take = Math.min(e.amount, excess);
          e.amount -= take;
          excess -= take;
          if (e.src) per.get(e.src.id).shieldExpired += take;
          if (e.amount <= 1e-9) list.shift();
        }
      }
      const running = m.state === 'running';
      const r = m.relic;
      const inside = [[], []];
      if (running) {
        runSec += DT;
        for (const u of m.units) {
          if (!u.alive) continue;
          const d = per.get(u.id);
          d.aliveSec += DT;
          const dx = u.x - r.x;
          const dy = u.y - r.y;
          if (dx * dx + dy * dy <= (r.radius + u.radius * 0.3) ** 2) { d.circleSec += DT; inside[u.team].push(d); }
          for (const s of u.status) {
            if (!CC_TYPES.includes(s.type)) continue;
            if (s.src && s.src.team !== u.team) per.get(s.src.id).cc[s.type] += DT;
            else if (!s.src) unknownCC[s.type] += DT;
          }
        }
        const a = inside[0].length;
        const b = inside[1].length;
        if ((a > 0) !== (b > 0)) {
          const t = a > 0 ? 0 : 1;
          const mine = inside[t];
          const gain = r.progress[t] - prevP[t];
          const drain = prevP[1 - t] - r.progress[1 - t];
          if (gain > 0) for (const d of mine) d.gain += gain / mine.length;
          if (drain > 0) for (const d of mine) d.drain += drain / mine.length;
        }
      }
      prevP = [r.progress[0], r.progress[1]];
    },
    onEnd(m, rec) {
      let statsDamage = 0;
      let statsHealing = 0;
      let bucketDamage = 0;
      const out = m.units.map((u, i) => {
        const d = per.get(u.id);
        statsDamage += u.stats.damage;
        statsHealing += u.stats.healing;
        for (const k of DMG_BUCKETS) bucketDamage += d.dmg[k];
        const log = castLog.get(u.id);
        return {
          champId: u.champId, team: u.team, slot: i % 3,
          alive: r2(d.aliveSec), circle: r2(d.circleSec), firstDeath: d.firstDeath === null ? null : r2(d.firstDeath),
          casts: rec.units[i].casts,
          castsHit: Object.fromEntries(ABILITY_SLOTS.map((s) => [s, (log[s] || []).filter((c) => c.hit).length])),
          dmg: roundObj(d.dmg), dmgSame: roundObj(d.dmgSame), hits: d.hits,
          shield: { granted: r2(d.shieldGranted), self: r2(d.shieldSelf), absorbed: r2(d.shieldAbsorbed), expired: r2(d.shieldExpired) },
          heal: { eff: r2(d.healEff), self: r2(d.healSelf) },
          cc: roundObj(d.cc), gain: r2(d.gain), drain: r2(d.drain), env: r2(d.env),
          stats: {
            kills: u.stats.kills, deaths: u.stats.deaths, assists: u.stats.assists, damage: r2(u.stats.damage), damageTaken: r2(u.stats.damageTaken),
            healing: r2(u.stats.healing), capture: r2(u.stats.captureSeconds), contest: r2(u.stats.contestSeconds), ults: u.stats.ultimatesCast,
          },
        };
      });
      rec.audit = {
        runSec: r2(runSec), units: out, unknownCC: roundObj(unknownCC),
        recon: { statsDamage: r2(statsDamage), dmgEvents: r2(recon.dmgEvents), bucketDamage: r2(bucketDamage), statsHealing: r2(statsHealing), healEvents: r2(recon.healEvents), shieldEvents: r2(recon.shieldEvents), envDamage: r2(recon.envDamage) },
      };
    },
  };
}

/** One audited match: the balance-sim record plus `audit`, with the bulky balance-sim `units` list dropped (casts live in audit.units). */
export function runAudited(desc, config = {}, opts = {}) {
  const rec = runMatch(desc, createObserver(opts), config);
  const { units, ...rest } = rec; // eslint-disable-line no-unused-vars
  return rest;
}

/* ------------------------------------------------------------------ */
/* Statistics helpers (clusters = seed pairs or counterfactual bases)   */
/* ------------------------------------------------------------------ */

const Z = 1.96;
/** Mean and 95% half-width of independent values (one value per cluster). */
function meanCI(vals) {
  const n = vals.length;
  if (!n) return { n: 0, mean: 0, half: 0 };
  const mu = mean(vals);
  const sd = n > 1 ? Math.sqrt(vals.reduce((s, v) => s + (v - mu) ** 2, 0) / (n - 1)) : 0;
  return { n, mean: mu, half: (Z * sd) / Math.sqrt(n) };
}
/** Ratio sum(y)/sum(x) with a cluster-robust (linearised) 95% half-width; items in the same cluster are not independent. */
function ratioCI(items, yFn, xFn, clusterFn) {
  let sy = 0;
  let sx = 0;
  for (const it of items) { sy += yFn(it); sx += xFn(it); }
  if (!sx) return { r: 0, half: 0, n: items.length, clusters: 0 };
  const r = sy / sx;
  const g = new Map();
  for (const it of items) { const k = clusterFn(it); g.set(k, (g.get(k) || 0) + yFn(it) - r * xFn(it)); }
  const G = g.size;
  let ss = 0;
  for (const v of g.values()) ss += v * v;
  const half = G > 1 ? Z * Math.sqrt((G / (G - 1)) * ss) / sx : 0;
  return { r, half, n: items.length, clusters: G };
}
const fx = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
const pm = (r, half, d = 1) => `${fx(r, d)} ±${fx(half, d)}`;

/* ------------------------------------------------------------------ */
/* Pair-level champion effect (side-neutral)                            */
/* ------------------------------------------------------------------ */

/** A pair = two matches with the same seed, compositions A and B, roles and spawns, with sides swapped. scoreA in {-0.5, 0, +0.5}. */
function pairsOf(rows) {
  const map = new Map();
  for (const r of rows) {
    if (!r.ok || r.cf) continue;
    const k = `${r.baseSeed}|${r.realmId}|${r.difficulty}|${r.pair}`;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  }
  const out = [];
  for (const [key, g] of map) {
    const h0 = g.find((r) => !r.swapped);
    const h1 = g.find((r) => r.swapped);
    if (g.length !== 2 || !h0 || !h1) continue;
    const winsA = (h0.winner === 0 ? 1 : 0) + (h1.winner === 1 ? 1 : 0);
    out.push({ key, realmId: h0.realmId, difficulty: h0.difficulty, compA: h0.comps[0], compB: h0.comps[1], roles: h0.roles, scoreA: winsA / 2 - 0.5, h0, h1 });
  }
  return out;
}

/** One value per pair in which `c` is on exactly one of the two compositions (composition-vs-composition result, side-neutral). */
function championPairValues(pairs, c, filter = () => true) {
  const out = [];
  for (const p of pairs) {
    const a = p.compA.indexOf(c);
    const b = p.compB.indexOf(c);
    if ((a >= 0) === (b >= 0)) continue;
    const slot = a >= 0 ? a : b;
    const item = { v: a >= 0 ? p.scoreA : -p.scoreA, slot, role: p.roles[slot], realmId: p.realmId, key: p.key };
    if (filter(item)) out.push(item);
  }
  return out;
}
const adjCell = (vals) => {
  const s = meanCI(vals.map((x) => x.v));
  return s.n ? `${fx(50 + 100 * s.mean)}% ±${fx(100 * s.half)} (n=${s.n})` : '-';
};
const adjStat = (vals) => {
  const s = meanCI(vals.map((x) => x.v));
  return { n: s.n, adj: 50 + 100 * s.mean, half: 100 * s.half };
};

/* ------------------------------------------------------------------ */
/* Logistic regression (E4)                                             */
/* ------------------------------------------------------------------ */

function inverse(M) {
  const n = M.length;
  const A = M.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c];
    if (Math.abs(d) < 1e-12) throw new Error('singular matrix');
    for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; if (f) for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((row) => row.slice(n));
}
const matMul = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0)));
const transpose = (A) => A[0].map((_, j) => A.map((r) => r[j]));

function logistic(X, y, groups, ridge = 1e-4) {
  const k = X[0].length;
  let beta = new Array(k).fill(0);
  let H;
  let p;
  for (let it = 0; it < 60; it++) {
    p = X.map((row) => 1 / (1 + Math.exp(-row.reduce((s, v, j) => s + v * beta[j], 0))));
    H = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => (a === b ? ridge : 0)));
    const g = beta.map((b) => -ridge * b);
    X.forEach((row, i) => {
      const w = p[i] * (1 - p[i]);
      for (let a = 0; a < k; a++) { g[a] += row[a] * (y[i] - p[i]); for (let b = 0; b < k; b++) H[a][b] += w * row[a] * row[b]; }
    });
    const Hinv = inverse(H);
    const step = Hinv.map((row) => row.reduce((s, v, j) => s + v * g[j], 0));
    beta = beta.map((b, j) => b + step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-9) break;
  }
  p = X.map((row) => 1 / (1 + Math.exp(-row.reduce((s, v, j) => s + v * beta[j], 0))));
  H = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => (a === b ? ridge : 0)));
  X.forEach((row, i) => { const w = p[i] * (1 - p[i]); for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) H[a][b] += w * row[a] * row[b]; });
  const bread = inverse(H);
  const sums = new Map();
  X.forEach((row, i) => { const s = sums.get(groups[i]) || new Array(k).fill(0); for (let a = 0; a < k; a++) s[a] += (y[i] - p[i]) * row[a]; sums.set(groups[i], s); });
  const meat = Array.from({ length: k }, () => new Array(k).fill(0));
  for (const s of sums.values()) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) meat[a][b] += s[a] * s[b];
  const G = sums.size;
  const V = matMul(matMul(bread, meat), transpose(bread)).map((row) => row.map((v) => (v * G) / Math.max(1, G - 1)));
  return { beta, V, clusters: G };
}

/* ------------------------------------------------------------------ */
/* Raw-run generation                                                   */
/* ------------------------------------------------------------------ */

function configFrom(str) {
  const o = {};
  if (!str) return o;
  for (const kv of str.split(',')) {
    const [k, v] = kv.split('=');
    if (!(k in MATCH_CONFIG) || !Number.isFinite(Number(v))) throw new Error(`Bad --config entry: ${kv}`);
    o[k] = Number(v);
  }
  return o;
}

function parseArgs(argv) {
  const o = {
    mode: null, label: 'run', baseSeed: 1000, pairs: 86, bases: 40, design: 'paired', difficulty: 'warrior', realms: REALM_IDS, forcedRole: null,
    noPlayerFlag: false, shard: [0, 1], out: null, files: [], e0Seeds: 30, verify: 12, expect: null, config: {}, quiet: false, mdOut: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--e0') o.mode = 'e0';
    else if (a === '--run') o.mode = 'run';
    else if (a === '--analyze') { o.mode = 'analyze'; while (argv[i + 1] && !argv[i + 1].startsWith('--')) o.files.push(next()); }
    else if (a === '--label') o.label = next();
    else if (a === '--base-seed') o.baseSeed = Number(next());
    else if (a === '--pairs') o.pairs = Number(next());
    else if (a === '--bases') o.bases = Number(next());
    else if (a === '--design') o.design = next();
    else if (a === '--difficulty') o.difficulty = next();
    else if (a === '--realms') o.realms = next().split(',').filter(Boolean);
    else if (a === '--forced-role') o.forcedRole = next();
    else if (a === '--no-player-flag') o.noPlayerFlag = true;
    else if (a === '--shard') o.shard = next().split('/').map(Number);
    else if (a === '--out') o.out = next();
    else if (a === '--e0-seeds') o.e0Seeds = Number(next());
    else if (a === '--verify') o.verify = Number(next());
    else if (a === '--expect') o.expect = next();
    else if (a === '--config') o.config = configFrom(next());
    else if (a === '--quiet') o.quiet = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  if (!['paired', 'swap'].includes(o.design)) throw new Error('--design must be paired or swap');
  if (!(o.difficulty in DIFFICULTIES)) throw new Error(`Unknown difficulty ${o.difficulty}`);
  for (const r of o.realms) if (!REALM_IDS.includes(r)) throw new Error(`Unknown realm ${r}`);
  if (o.forcedRole && !['objective', 'aggressive', 'defensive'].includes(o.forcedRole)) throw new Error('bad --forced-role');
  return o;
}

export function buildJobs(o) {
  const jobs = [];
  if (o.design === 'paired') {
    for (const realmId of o.realms) {
      for (let pair = 0; pair < o.pairs; pair++) {
        for (const half of [0, 1]) {
          const d = describeMatch(o.baseSeed, realmId, o.difficulty, 2 * pair + half);
          if (o.forcedRole) d.roles = [o.forcedRole, o.forcedRole, o.forcedRole];
          jobs.push(d);
        }
      }
    }
    return jobs;
  }
  // counterfactual swap: for every base match (composition, roles, spawns and seed fixed) replace ONE slot by each of the 7 champions.
  // Duplicates of a champion already on the field are allowed here only (flagged in cf.dupSame / cf.dupEnemy).
  let counter = 0;
  for (const realmId of o.realms) {
    for (let b = 0; b < o.bases; b++) {
      const d = describeMatch(o.baseSeed, realmId, o.difficulty, b);
      const team = counter % 2;
      const slot = (counter >> 1) % 3;
      counter++;
      for (const champ of PLAYABLE_IDS) {
        const comps = [[...d.comps[0]], [...d.comps[1]]];
        const original = comps[team][slot];
        comps[team][slot] = champ;
        const others = comps[team].filter((_, i) => i !== slot);
        jobs.push({
          ...d, comps, player: comps[0][0],
          cf: { key: `${o.baseSeed}|${realmId}|${b}`, team, slot, champ, original: champ === original, dupSame: others.includes(champ), dupEnemy: comps[1 - team].includes(champ) },
        });
      }
    }
  }
  return jobs;
}

function runJobs(jobs, o, tag) {
  const t0 = Date.now();
  const rows = [];
  jobs.forEach((d, i) => {
    const r = runAudited(d, o.config, { noPlayerFlag: o.noPlayerFlag });
    r.baseSeed = o.baseSeed;
    rows.push(r);
    if (!o.quiet && ((i + 1) % 100 === 0 || i + 1 === jobs.length)) console.error(`  ${tag} ${i + 1}/${jobs.length} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  });
  return rows;
}

/* ------------------------------------------------------------------ */
/* E0 validation                                                        */
/* ------------------------------------------------------------------ */

function e0(o) {
  const jobs = [];
  for (const realmId of REALM_IDS) for (const difficulty of Object.keys(DIFFICULTIES)) for (let i = 0; i < o.e0Seeds; i++) jobs.push(describeMatch(o.baseSeed, realmId, difficulty, i));
  const L = [];
  const fails = [];
  const check = (name, ok, detail = '') => { L.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  ${detail}` : ''}`); if (!ok) fails.push(name); };
  L.push(`E0 instrumentation validation: ${jobs.length} matches (${REALM_IDS.length} realms x ${Object.keys(DIFFICULTIES).length} difficulties x ${o.e0Seeds} seeds), base seed ${o.baseSeed}`);
  L.push(`MATCH_CONFIG ${JSON.stringify({ ...MATCH_CONFIG, ...o.config })}`);
  const rows = runJobs(jobs, o, 'e0');
  const digest = digestOf(rows);
  L.push(`instrumented digest ${digest}${o.expect ? ` (expected ${o.expect})` : ''}`);
  if (o.expect) check('instrumented run reproduces the accepted digest (observer does not perturb the simulation)', digest === o.expect);
  check('all matches ended normally with no invalid state', rows.every((r) => r.ok && !r.invalid));
  const rel = (a, b) => Math.abs(a - b) / Math.max(1, Math.abs(a), Math.abs(b));
  let worst = { dmg: 0, bucket: 0, heal: 0 };
  let cc = { known: 0, unknown: 0 };
  let attrib = { same: 0, delayed: 0, unattr: 0 };
  let absorbBad = 0;
  let circleBad = 0;
  for (const r of rows) {
    const rc = r.audit.recon;
    worst.dmg = Math.max(worst.dmg, rel(rc.statsDamage, rc.dmgEvents));
    worst.bucket = Math.max(worst.bucket, rel(rc.dmgEvents, rc.bucketDamage));
    worst.heal = Math.max(worst.heal, rel(rc.statsHealing, rc.healEvents + rc.shieldEvents));
    for (const u of r.audit.units) {
      if (u.shield.absorbed > u.shield.granted + 0.5) absorbBad++;
      if (u.circle > u.alive + 0.01) circleBad++;
      for (const t of CC_TYPES) cc.known += u.cc[t];
      for (const s of ABILITY_SLOTS) { attrib.same += u.dmgSame[s]; attrib.delayed += u.dmg[s] - u.dmgSame[s]; }
      attrib.unattr += u.dmg.unattributed;
    }
    for (const t of CC_TYPES) cc.unknown += r.audit.unknownCC[t];
  }
  check('sum of unit stats.damage equals sum of damage events with a source', worst.dmg < 1e-4, `worst relative error ${worst.dmg.toExponential(2)} (rounding of 0.01 per unit)`);
  check('damage buckets (basic, 4 slots, burn, zone, other, unattributed) add up to the same total', worst.bucket < 1e-4, `worst relative error ${worst.bucket.toExponential(2)}`);
  check('stats.healing equals effective-heal events plus shield-granted events', worst.heal < 1e-4, `worst relative error ${worst.heal.toExponential(2)}`);
  check('credited shield absorbed never exceeds shield granted', absorbBad === 0, `${absorbBad} violations`);
  check('time in circle never exceeds time alive', circleBad === 0, `${circleBad} violations`);
  const totAb = attrib.same + attrib.delayed + attrib.unattr;
  L.push(`INFO  ability damage attribution: ${fx((100 * attrib.same) / totAb)}% same-tick (EXACT*), ${fx((100 * attrib.delayed) / totAb)}% delayed (APPROXIMATE), ${fx((100 * attrib.unattr) / totAb)}% unattributed`);
  L.push(`INFO  crowd-control seconds with a known enemy source ${fx(cc.known, 0)} s, source-less ${fx(cc.unknown, 0)} s (${fx((100 * cc.unknown) / Math.max(1, cc.known + cc.unknown))}% not creditable)`);
  const n = Math.min(o.verify, jobs.length);
  const again = jobs.slice(0, n).map((d) => runAudited(d, o.config, { noPlayerFlag: o.noPlayerFlag }));
  let identical = true;
  again.forEach((r, i) => { if (JSON.stringify(r.audit) !== JSON.stringify(rows[i].audit) || r.winner !== rows[i].winner || r.duration !== rows[i].duration) identical = false; });
  check(`deterministic: re-running the first ${n} matches reproduces outcomes and every audit number`, identical);
  L.push(fails.length ? `\nE0 RESULT: FAIL (${fails.length}): ${fails.join('; ')}` : '\nE0 RESULT: PASS');
  console.log(L.join('\n'));
  if (o.out) writeFileSync(o.out, JSON.stringify({ meta: { label: 'e0', commit: gitInfo(), generated: new Date().toISOString(), config: { ...MATCH_CONFIG, ...o.config }, digest }, rows: undefined }));
  if (fails.length) process.exitCode = 2;
}

/* ------------------------------------------------------------------ */
/* Analysis                                                             */
/* ------------------------------------------------------------------ */

function loadRuns(files) {
  const byLabel = new Map();
  const metas = new Map();
  for (const f of files) {
    const raw = readFileSync(f);
    const j = JSON.parse((f.endsWith('.gz') ? gunzipSync(raw) : raw).toString('utf8'));
    const label = j.meta.label;
    if (!byLabel.has(label)) { byLabel.set(label, new Map()); metas.set(label, []); }
    metas.get(label).push(j.meta);
    const seen = byLabel.get(label);
    for (const r of j.rows) seen.set(`${r.baseSeed}|${r.realmId}|${r.difficulty}|${r.index}|${r.cf ? `${r.cf.key}|${r.cf.champ}` : ''}`, r);
  }
  return { rows: new Map([...byLabel].map(([k, v]) => [k, [...v.values()]])), metas };
}

function secChampionTable(L, title, rows) {
  const pairs = pairsOf(rows);
  const head = ['champion', 'pairs', 'adjusted win% ±95CI (pair-level)', 'vs 50%'];
  const seeds = [...new Set(rows.map((r) => r.baseSeed))].sort();
  const body = PLAYABLE_IDS.map((c) => {
    const v = championPairValues(pairs, c);
    const s = adjStat(v);
    const per = seeds.map((sd) => { const x = adjStat(championPairValues(pairs.filter((p) => p.h0.baseSeed === sd), c)); return `${fx(x.adj)}`; });
    return [NAME(c), s.n, `${fx(s.adj)} ±${fx(s.half)}`, `${s.adj - 50 >= 0 ? '+' : ''}${fx(s.adj - 50)} pp${Math.abs(s.adj - 50) > s.half ? ' *' : ''}`, ...per];
  });
  L.push(sec(title));
  L.push(`pairs: ${pairs.length} (${rows.length} matches), base seeds ${seeds.join(', ')}. "*" = interval excludes 50%. Right-hand columns: the same estimate per base seed (replication).`);
  L.push(table([...head, ...seeds.map((s) => `seed ${s}`)], body, ['l', 'r', 'r', 'r', ...seeds.map(() => 'r')]));
  return pairs;
}

function analyzeE1(L, rows) {
  const pairs = secChampionTable(L, 'E1. BASELINE: composition-vs-composition adjusted win rate per champion', rows);
  L.push('Method: each pair plays composition A vs B on both sides with identical roles/spawns/seed, so side effects cancel. For champion c, only pairs where c is on exactly one composition count; the value is that composition\'s result (win both halves = 100%, split = 50%, lose both = 0%). One value per pair: no champion is counted twice per match, and uncertainty is the pair-level 95% interval. Value = the whole team\'s result with c on it, so teammates and opponents enter it (see E4).');
  const roles = ['objective', 'aggressive', 'defensive'];
  L.push(sec('E2a. CHAMPION x ROLE (role = the AI role assigned to the slot c occupied; same role on both teams in a pair)'));
  L.push(table(['champion', ...roles, 'all'], PLAYABLE_IDS.map((c) => [NAME(c), ...roles.map((r) => adjCell(championPairValues(pairs, c, (x) => x.role === r))), adjCell(championPairValues(pairs, c))]), ['l', 'r', 'r', 'r', 'r']));
  const roleCount = (c, r) => championPairValues(pairs, c, (x) => x.role === r).length;
  L.push(`Share of each champion's pairs spent in each role: ${PLAYABLE_IDS.map((c) => `${NAME(c)} ${roles.map((r) => fx((100 * roleCount(c, r)) / Math.max(1, championPairValues(pairs, c).length), 0)).join('/')}%`).join('; ')} (objective/aggressive/defensive)`);
  L.push(sec('E5. CHAMPION x REALM (adjusted win%; flag only intervals that exclude 50)'));
  L.push(table(['champion', ...REALM_IDS], PLAYABLE_IDS.map((c) => [NAME(c), ...REALM_IDS.map((rid) => { const s = adjStat(championPairValues(pairs, c, (x) => x.realmId === rid)); return s.n ? `${fx(s.adj, 0)}±${fx(s.half, 0)}${Math.abs(s.adj - 50) > s.half ? '*' : ''} (${s.n})` : '-'; })]), ['l', ...REALM_IDS.map(() => 'r')]));
  L.push('(adjusted% ±half-width (pairs). With about 25 to 30 pairs per cell the intervals are wide, and with 49 cells about 2 or 3 will exclude 50 by chance alone.)');
  // E4 regression on halves
  const X = [];
  const y = [];
  const grp = [];
  for (const r of rows) {
    if (!r.ok || r.cf) continue;
    const feat = new Array(PLAYABLE_IDS.length - 1).fill(0);
    PLAYABLE_IDS.slice(0, -1).forEach((c, j) => { feat[j] = r.comps[0].filter((x) => x === c).length - r.comps[1].filter((x) => x === c).length; });
    X.push([1, ...feat]);
    y.push(r.winner === 0 ? 1 : 0);
    grp.push(`${r.baseSeed}|${r.realmId}|${r.pair}`);
  }
  L.push(sec('E4. COMPOSITION-ADJUSTED CHAMPION EFFECT (logistic regression on team-0 win; cluster-robust by seed pair)'));
  try {
    const { beta, V, clusters } = logistic(X, y, grp);
    const K = PLAYABLE_IDS.length;
    const b7 = [...beta.slice(1), 0];
    const V7 = Array.from({ length: K }, (_, a) => Array.from({ length: K }, (_, b) => (a < K - 1 && b < K - 1 ? V[a + 1][b + 1] : 0)));
    const body = PLAYABLE_IDS.map((c, i) => {
      const a = new Array(K).fill(-1 / K);
      a[i] += 1;
      const coef = a.reduce((s, v, j) => s + v * b7[j], 0);
      let varc = 0;
      for (let p = 0; p < K; p++) for (let q = 0; q < K; q++) varc += a[p] * a[q] * V7[p][q];
      const se = Math.sqrt(Math.max(0, varc));
      return [NAME(c), fx(coef, 3), fx(se, 3), `${coef >= 0 ? '+' : ''}${fx(25 * coef)} ±${fx(25 * Z * se)} pp`, Math.abs(coef) > Z * se ? '*' : ''];
    });
    L.push(table(['champion', 'log-odds (centred)', 'robust SE', 'approx win effect', 'excl. 0'], body, ['l', 'r', 'r', 'r', 'r']));
    L.push(`Side intercept (team 0 at an even composition): ${fx(100 / (1 + Math.exp(-beta[0])), 1)}% (log-odds ${fx(beta[0], 3)}, SE ${fx(Math.sqrt(V[0][0]), 3)}). ${X.length} matches in ${clusters} pair clusters.`);
    L.push('Features: (copies of c on team 0) - (copies on team 1); coefficients are centred on the roster mean. Approx win effect = 25 x log-odds (valid near 50%): the change in a team\'s win chance from swapping an average champion for c. It adjusts for who else is on the field but not for role or realm (roles are identical on both sides; realm effects cancel by symmetry).');
  } catch (e) { L.push(`regression failed: ${e.message}`); }
  // teammate/opponent descriptive tables
  L.push(sec('E4b. DESCRIPTIVE: pair-level result of champion row WHEN column champion is on the same team / on the opposing team (n pairs; no intervals, hypothesis-generating only)'));
  const withOpp = (c, d, same) => {
    const v = [];
    for (const p of pairs) {
      for (const [mine, other, sign] of [[p.compA, p.compB, 1], [p.compB, p.compA, -1]]) {
        if (!mine.includes(c) || other.includes(c)) continue;
        const has = same ? mine.includes(d) : other.includes(d);
        if (c !== d && has) v.push(sign * p.scoreA);
      }
    }
    return v;
  };
  for (const same of [true, false]) {
    L.push(same ? 'With teammate (column):' : 'Against opponent (column):');
    L.push(table(['champion', ...PLAYABLE_IDS.map(NAME)], PLAYABLE_IDS.map((c) => [NAME(c), ...PLAYABLE_IDS.map((d) => { const v = withOpp(c, d, same); return c === d || !v.length ? '-' : `${fx(50 + 100 * mean(v), 0)} (${v.length})`; })]), ['l', ...PLAYABLE_IDS.map(() => 'r')]));
  }
}

function analyzeForced(L, runs) {
  const keys = [...runs.keys()].filter((k) => k.startsWith('e2-'));
  if (!keys.length) return;
  L.push(sec('E2b. FORCED-ROLE VARIANTS (all three slots use the same AI role; same seeds, compositions and spawns as E1)'));
  const base = runs.get('e1');
  const cols = [['mixed (E1)', base], ...keys.sort().map((k) => [k.replace('e2-', 'all '), runs.get(k)])];
  const cells = cols.map(([, rows]) => (rows ? pairsOf(rows) : null));
  L.push(table(['champion', ...cols.map(([n]) => n)], PLAYABLE_IDS.map((c) => [NAME(c), ...cells.map((p) => (p ? adjCell(championPairValues(p, c)) : '-'))]), ['l', ...cols.map(() => 'r')]));
  L.push('A champion whose rate moves a lot between columns is role-sensitive in the AI scripts; one that stays high or low in all columns is not explained by role.');
}

function analyzeE3(L, rows) {
  const cf = rows.filter((r) => r.ok && r.cf);
  const bases = new Map();
  for (const r of cf) { if (!bases.has(r.cf.key)) bases.set(r.cf.key, []); bases.get(r.cf.key).push(r); }
  const complete = [...bases.values()].filter((g) => g.length === PLAYABLE_IDS.length);
  L.push(sec('E3. COUNTERFACTUAL SWAP: one slot replaced by each of the 7 champions; seed, realm, roles, spawns and the other five champions fixed'));
  L.push(`${complete.length} complete bases (${cf.length} matches; ${bases.size - complete.length} incomplete bases dropped). Duplicates of a champion already on the field are PERMITTED HERE ONLY and flagged.`);
  const effect = (filterVariant, filterBase = () => true) => {
    const vals = new Map(PLAYABLE_IDS.map((c) => [c, []]));
    for (const g of complete) {
      if (!filterBase(g[0])) continue;
      const use = g.filter(filterVariant);
      if (use.length < 2) continue;
      const m = mean(use.map((r) => (r.winner === r.cf.team ? 1 : 0)));
      for (const r of use) vals.get(r.cf.champ).push((r.winner === r.cf.team ? 1 : 0) - m);
    }
    return vals;
  };
  const show = (vals) => PLAYABLE_IDS.map((c) => { const s = meanCI(vals.get(c)); return [NAME(c), s.n, `${s.mean >= 0 ? '+' : ''}${fx(100 * s.mean)} ±${fx(100 * s.half)} pp${Math.abs(s.mean) > s.half ? ' *' : ''}`]; });
  L.push('All variants (win probability of the swapped team relative to the mean of the 7 variants in the same base, base = cluster):');
  L.push(table(['champion in slot', 'bases', 'effect ±95CI'], show(effect(() => true)), ['l', 'r', 'r']));
  L.push('Sensitivity, excluding variants that duplicate a champion on the SAME team (the case the real game never produces):');
  L.push(table(['champion in slot', 'bases', 'effect ±95CI'], show(effect((r) => !r.cf.dupSame)), ['l', 'r', 'r']));
  const roles = ['objective', 'aggressive', 'defensive'];
  L.push('By role of the swapped slot (no duplicates on the same team):');
  L.push(table(['champion', ...roles], PLAYABLE_IDS.map((c) => [NAME(c), ...roles.map((role) => { const s = meanCI(effect((r) => !r.cf.dupSame, (r) => r.roles[r.cf.slot] === role).get(c)); return s.n ? `${s.mean >= 0 ? '+' : ''}${fx(100 * s.mean, 0)} ±${fx(100 * s.half, 0)} (${s.n})` : '-'; })]), ['l', 'r', 'r', 'r']));
  const noise = complete.map((g) => g.filter((r) => !r.cf.dupSame)).filter((g) => g.length > 1);
  L.push(`Note: outcomes of different variants in one base diverge chaotically after the first interaction, so each variant is one noisy sample; the base-level pairing removes composition, role, realm and slot effects, not that noise. ${noise.length} bases entered the sensitivity table.`);
}

function analyzeE6(L, rows, title) {
  const items = [];
  for (const r of rows) {
    if (!r.ok) continue;
    const cluster = r.cf ? r.cf.key : `${r.baseSeed}|${r.realmId}|${r.difficulty}|${r.pair}`;
    r.audit.units.forEach((u) => items.push({ u, r, cluster }));
  }
  const by = (c) => items.filter((x) => x.u.champId === c);
  const cl = (x) => x.cluster;
  L.push(sec(title));
  L.push(`${items.length} champion appearances from ${rows.filter((r) => r.ok).length} matches. Intervals are cluster-robust over seed pairs (appearances from one pair are not independent). Exactness: see tool header; "E" exact, "E*" same-tick ability damage, "~" approximate.`);
  // usage vs effect per slot
  const slotRows = [];
  for (const c of PLAYABLE_IDS) {
    const ap = by(c);
    for (const s of SLOTS) {
      const cd = s === 'basic' ? CHAMPIONS[c].basic.cooldown : CHAMPIONS[c].abilities[s].cooldown;
      const casts = ratioCI(ap, (x) => x.u.casts[s] || 0, () => 1, cl);
      const util = ratioCI(ap, (x) => x.u.casts[s] || 0, (x) => x.u.alive / cd + 1, cl);
      const dmgCast = ratioCI(ap, (x) => x.u.dmg[s], (x) => x.u.casts[s] || 0, cl);
      const same = ap.reduce((a, x) => a + x.u.dmgSame[s], 0) / Math.max(1e-9, ap.reduce((a, x) => a + x.u.dmg[s], 0));
      if (s === 'basic') slotRows.push([NAME(c), s, pm(casts.r, casts.half), `${fx(100 * util.r, 0)}%`, `${pm(dmgCast.r, dmgCast.half)} E`, '-', '-']);
      else {
        const hits = ratioCI(ap, (x) => x.u.hits[s], (x) => x.u.casts[s] || 0, cl);
        const hit = ratioCI(ap, (x) => x.u.castsHit[s], (x) => x.u.casts[s] || 0, cl);
        slotRows.push([NAME(c), s, pm(casts.r, casts.half), `${fx(100 * util.r, 0)}%`, `${pm(dmgCast.r, dmgCast.half)} ${same > 0.9 ? 'E*' : '~'} (${fx(100 * same, 0)}% same-tick)`, `${pm(hits.r, hits.half, 2)} ~`, `${fx(100 * hit.r, 0)}% ±${fx(100 * hit.half, 0)} ~`]);
      }
    }
  }
  L.push('\nE6a. USAGE vs EFFECT per slot (casts per appearance; cooldown utilisation = casts / (alive seconds / cooldown + 1); damage per cast; damaging hit events per cast; share of casts with at least one attributed hit)');
  L.push(table(['champion', 'slot', 'casts/appearance', 'util', 'damage per cast', 'hit events/cast', 'casts with a hit'], slotRows, ['l', 'l', 'r', 'r', 'r', 'r', 'r']));
  L.push('Zero damage per cast does not mean a useless ability (shields, heals, crowd control, mobility); read E6b for those.');
  // per champion profile
  const prof = PLAYABLE_IDS.map((c) => {
    const ap = by(c);
    const one = (fn) => { const s = ratioCI(ap, fn, () => 1, cl); return pm(s.r, s.half, 0); };
    const aliveShare = ratioCI(ap, (x) => x.u.alive, (x) => x.r.audit.runSec, cl);
    const circleShare = ratioCI(ap, (x) => x.u.circle, (x) => x.u.alive, cl);
    const dpm = ratioCI(ap, (x) => x.u.stats.deaths, (x) => x.u.alive / 60, cl);
    const ccTot = (x) => CC_TYPES.reduce((a, t) => a + x.u.cc[t], 0);
    return [NAME(c), `${fx(100 * aliveShare.r, 0)}%`, `${fx(100 * circleShare.r, 0)}% ±${fx(100 * circleShare.half, 0)}`, pm(dpm.r, dpm.half, 2),
      one((x) => x.u.stats.damage), one((x) => x.u.stats.damageTaken), one((x) => x.u.heal.eff), one((x) => x.u.shield.granted), one((x) => x.u.shield.absorbed), one((x) => x.u.shield.expired),
      one((x) => ccTot(x) - x.u.cc.chilled - x.u.cc.shocked), one((x) => x.u.cc.chilled + x.u.cc.shocked), one((x) => x.u.gain), one((x) => x.u.drain)];
  });
  L.push('\nE6b. CHAMPION PROFILE per appearance (E: damage, taken, effective heal, shield granted, alive/circle time; ~: shield absorbed/expired, CC seconds, relic gain and drain share)');
  L.push(table(['champion', 'alive%', 'circle share of alive time', 'deaths per alive-min', 'damage', 'taken', 'eff. heal', 'shield granted', 'shield absorbed ~', 'shield expired ~', 'hard CC s ~ (stun/root/slow)', 'combo marks s ~ (chill/shock)', 'relic gain ~', 'relic drain ~'], prof, ['l', ...Array(13).fill('r')]));
  const bucket = PLAYABLE_IDS.map((c) => {
    const ap = by(c);
    const tot = ap.reduce((a, x) => a + DMG_BUCKETS.reduce((s, k) => s + x.u.dmg[k], 0), 0) || 1;
    return [NAME(c), ...DMG_BUCKETS.map((k) => `${fx((100 * ap.reduce((a, x) => a + x.u.dmg[k], 0)) / tot, 0)}%`)];
  });
  L.push('\nE6c. SHARE OF EACH CHAMPION\'S DAMAGE BY SOURCE (basic, burn, zone are exact; slot shares include approximate delayed credit)');
  L.push(table(['champion', ...DMG_BUCKETS], bucket, ['l', ...DMG_BUCKETS.map(() => 'r')]));
  const unk = rows.filter((r) => r.ok).reduce((a, r) => { for (const t of CC_TYPES) { a.k += r.audit.units.reduce((s, u) => s + u.cc[t], 0); a.u += r.audit.unknownCC[t]; } return a; }, { k: 0, u: 0 });
  L.push(`CC seconds with no creditable enemy source: ${fx((100 * unk.u) / Math.max(1, unk.k + unk.u))}% of all sampled CC/combo-mark seconds.`);
  L.push('Unavailable: overheal (heal events carry only the gained amount), hit rate of basic attacks, damage from sourceless effects (lava) per ability.');
  return items;
}

function analyzeCompare(L, runs, a, b, title) {
  if (!runs.get(a) || !runs.get(b)) return;
  const pa = pairsOf(runs.get(a));
  const pb = pairsOf(runs.get(b));
  L.push(sec(title));
  L.push(table(['champion', a, b, `rank ${a}`, `rank ${b}`], (() => {
    const sa = PLAYABLE_IDS.map((c) => adjStat(championPairValues(pa, c)));
    const sb = PLAYABLE_IDS.map((c) => adjStat(championPairValues(pb, c)));
    const rank = (arr) => arr.map((x) => 1 + arr.filter((y) => y.adj > x.adj).length);
    const ra = rank(sa);
    const rb = rank(sb);
    return PLAYABLE_IDS.map((c, i) => [NAME(c), `${fx(sa[i].adj)} ±${fx(sa[i].half)} (n=${sa[i].n})`, `${fx(sb[i].adj)} ±${fx(sb[i].half)} (n=${sb[i].n})`, ra[i], rb[i]]);
  })(), ['l', 'r', 'r', 'r', 'r']));
}

function analyze(o) {
  const { rows: runs, metas } = loadRuns(o.files);
  const L = [];
  L.push('CHAMPION AUDIT REPORT (AI-vs-AI simulation only; no human, browser or device involved)');
  for (const [label, ms] of metas) L.push(`run ${label}: ${runs.get(label).length} matches; ${ms.map((m) => `seed ${m.baseSeed} ${m.design} ${m.difficulty}${m.forcedRole ? ` forced-role=${m.forcedRole}` : ''}${m.noPlayerFlag ? ' no-player-flag' : ''} commit ${m.commit}`).filter((v, i, a) => a.indexOf(v) === i).join('; ')}`);
  L.push(`MATCH_CONFIG ${JSON.stringify(MATCH_CONFIG)}`);
  const all = [...runs.values()].flat();
  L.push(`Digest of all outcomes in the files: ${digestOf(all.filter((r) => !r.cf))} (non-counterfactual rows) | errors or invalid states: ${all.filter((r) => !r.ok || r.invalid).length}`);
  if (runs.get('e1')) { analyzeE1(L, runs.get('e1')); analyzeE6(L, runs.get('e1'), 'E6. EFFECTIVENESS PROFILE (E1 data)'); }
  analyzeForced(L, runs);
  if (runs.get('e3')) analyzeE3(L, runs.get('e3'));
  analyzeCompare(L, runs, 'e1', 'e7', 'E7. PLAYER-FLAG CHECK: E1 (flag on slot 0 of both teams) vs the same seeds with the flag cleared');
  analyzeCompare(L, runs, 'e1', 'e8', 'E8. LEGEND SANITY RUN (team 1 buffed on both halves of every pair; ranking consistency only, not a fairness measure)');
  console.log(L.join('\n'));
}

/* ------------------------------------------------------------------ */

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.mode === 'e0') return e0(o);
  if (o.mode === 'analyze') return analyze(o);
  if (o.mode !== 'run') { console.log('usage: --e0 | --run | --analyze (see the header of this file)'); return undefined; }
  const jobs = buildJobs(o).filter((_, i) => i % o.shard[1] === o.shard[0]);
  if (!o.quiet) console.error(`${o.label}: ${jobs.length} matches (design ${o.design}, ${o.difficulty}, base seed ${o.baseSeed}, shard ${o.shard.join('/')})`);
  const rows = runJobs(jobs, o, o.label);
  const meta = {
    label: o.label, design: o.design, baseSeed: o.baseSeed, difficulty: o.difficulty, pairs: o.pairs, bases: o.bases, forcedRole: o.forcedRole, noPlayerFlag: o.noPlayerFlag,
    realms: o.realms, shard: o.shard, config: { ...MATCH_CONFIG, ...o.config }, commit: gitInfo(), node: process.version, generated: new Date().toISOString(),
  };
  if (o.out) { writeFileSync(o.out, JSON.stringify({ meta, rows })); console.error(`Wrote ${o.out}`); }
  console.log(`${o.label}: ${rows.length} matches, digest ${digestOf(rows.filter((r) => !r.cf))}, errors/invalid ${rows.filter((r) => !r.ok || r.invalid).length}`);
  if (rows.some((r) => !r.ok || r.invalid)) process.exitCode = 1;
  return undefined;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
