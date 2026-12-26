#!/usr/bin/env node
/**
 * Nyriel retreat diagnostic. READ-ONLY and NOT part of `npm test`: changes no game file or value.
 * For every Nyriel unit in the paired Warrior matches it records retreat episodes (health at start, damage taken in the preceding
 * 3 s by source champion, duration, outcome: recovered / died while retreating / match ended), how deaths happen (AI mode and distance
 * from the circle at death) and escape-ability use during retreats. Same match set as champion-audit E1.
 *
 *   node tests/tools/nyriel-diagnostic.mjs [--pairs 20] [--base-seed 1000] [--champ nyriel] [--out FILE.json]
 */
import { writeFileSync } from 'node:fs';
import { REALMS } from '../../js/data/realms.js';
import { DT, describeMatch, runMatch, table } from './balance-sim.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const PAIRS = Number(opt('--pairs', 20));
const BASE = Number(opt('--base-seed', 1000));
const CHAMP = opt('--champ', 'nyriel');
const OUT = opt('--out', null);

const episodes = [];
const deaths = [];
const totals = { units: 0, alive: 0, retreatTime: 0, casts: { a2: 0, a3: 0 }, retreatCasts: { a2: 0, a3: 0 } };

function observer() {
  const st = new Map(); // unit id -> state
  return {
    onTick(m) {
      if (m.state !== 'running') return;
      for (const e of m.events) {
        if (e.type === 'damage' && e.target && e.target.champId === CHAMP) {
          const s = st.get(e.target.id);
          if (s) s.hits.push({ t: m.time, amount: e.amount, src: e.src ? e.src.champId : 'env', kind: e.kind });
        }
        if (e.type === 'cast' && e.unit && e.unit.champId === CHAMP && (e.slot === 'a2' || e.slot === 'a3')) {
          const s = st.get(e.unit.id);
          totals.casts[e.slot]++;
          if (s && s.retreat) { totals.retreatCasts[e.slot]++; s.retreat.casts[e.slot]++; }
        }
      }
      for (const u of m.units) {
        if (u.champId !== CHAMP || !u.ai) continue;
        let s = st.get(u.id);
        if (!s) { s = { hits: [], retreat: null, wasAlive: true, mode: null }; st.set(u.id, s); totals.units++; }
        s.hits = s.hits.filter((h) => m.time - h.t <= 3);
        const relic = m.relic;
        const dist = Math.hypot(u.x - relic.x, u.y - relic.y);
        if (u.alive) {
          totals.alive += DT;
          if (u.ai.retreating) totals.retreatTime += DT;
          if (u.ai.retreating && !s.retreat) {
            const bySrc = {};
            for (const h of s.hits) bySrc[h.src] = (bySrc[h.src] || 0) + h.amount;
            const enemiesNear = m.units.filter((x) => x.alive && x.team !== u.team && Math.hypot(x.x - u.x, x.y - u.y) < 400).length;
            s.retreat = { start: m.time, hp: u.hp / u.maxHp, role: u.ai.role, dist, dmg3s: s.hits.reduce((a, h) => a + h.amount, 0), bySrc, enemiesNear, casts: { a2: 0, a3: 0 } };
          } else if (!u.ai.retreating && s.retreat) {
            episodes.push({ ...s.retreat, dur: m.time - s.retreat.start, outcome: 'recovered', endHp: u.hp / u.maxHp });
            s.retreat = null;
          }
          s.mode = u.ai.mode;
          s.dist = dist;
          s.hpPct = u.hp / u.maxHp;
        } else if (s.wasAlive) {
          // just died
          deaths.push({ mode: s.mode, dist: s.dist, hp: s.hpPct, retreating: !!s.retreat, role: u.ai.role });
          if (s.retreat) { episodes.push({ ...s.retreat, dur: m.time - s.retreat.start, outcome: 'died', endHp: 0 }); s.retreat = null; }
          s.hits = [];
        }
        s.wasAlive = u.alive;
      }
    },
    onEnd(m) {
      for (const s of st.values()) if (s.retreat) { episodes.push({ ...s.retreat, dur: m.time - s.retreat.start, outcome: 'ended', endHp: s.hpPct }); s.retreat = null; }
    },
  };
}

const jobs = [];
for (const r of REALMS) for (let p = 0; p < PAIRS; p++) for (const half of [0, 1]) jobs.push(describeMatch(BASE, r.id, 'warrior', 2 * p + half));
let bad = 0;
jobs.forEach((d, i) => { const rec = runMatch(d, observer()); if (!rec.ok || rec.invalid) bad++; if ((i + 1) % 100 === 0) console.error(`  ${i + 1}/${jobs.length}`); });

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (v, t) => (t ? `${(100 * v / t).toFixed(0)}%` : '-');
const per = (n) => (n / totals.units).toFixed(2);
console.log(`NYRIEL-STYLE RETREAT DIAGNOSTIC for ${CHAMP}: ${jobs.length} Warrior matches (${REALMS.length} realms x ${PAIRS} pairs x 2 halves, base seed ${BASE}); errors/invalid: ${bad}. AI-vs-AI only.`);
console.log(`units ${totals.units}, alive ${(totals.alive / 60).toFixed(0)} min, retreat share of alive ${pct(totals.retreatTime, totals.alive)}, retreat episodes ${episodes.length} (${per(episodes.length)} per unit), deaths ${deaths.length} (${(deaths.length / (totals.alive / 60)).toFixed(2)} per alive-minute)`);
console.log('\nRetreat episodes by outcome:');
const byOut = {};
for (const e of episodes) (byOut[e.outcome] ||= []).push(e);
console.log(table(['outcome', 'n', 'share', 'mean dur s', 'mean start hp', 'mean dmg in prior 3s', 'mean enemies <400', 'mean dist at start'],
  Object.entries(byOut).map(([k, v]) => [k, v.length, pct(v.length, episodes.length), mean(v.map((e) => e.dur)).toFixed(1), (100 * mean(v.map((e) => e.hp))).toFixed(0) + '%', mean(v.map((e) => e.dmg3s)).toFixed(0), mean(v.map((e) => e.enemiesNear)).toFixed(1), mean(v.map((e) => e.dist)).toFixed(0)]),
  ['l', 'r', 'r', 'r', 'r', 'r', 'r', 'r']));
console.log('\nRetreat start by role:');
const byRole = {};
for (const e of episodes) (byRole[e.role] ||= []).push(e);
console.log(table(['role', 'n', 'died while retreating', 'mean dur s'], Object.entries(byRole).map(([k, v]) => [k, v.length, pct(v.filter((e) => e.outcome === 'died').length, v.length), mean(v.map((e) => e.dur)).toFixed(1)]), ['l', 'r', 'r', 'r']));
console.log('\nWho dealt the damage in the 3 s before a retreat began (share of that damage):');
const src = {};
let srcTotal = 0;
for (const e of episodes) for (const [k, v] of Object.entries(e.bySrc)) { src[k] = (src[k] || 0) + v; srcTotal += v; }
console.log(table(['source', 'share'], Object.entries(src).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, pct(v, srcTotal)]), ['l', 'r']));
console.log('\nDeaths: AI mode just before death, whether already retreating, mean distance from circle, mean hp% in last sample:');
const byMode = {};
for (const d of deaths) (byMode[d.mode] ||= []).push(d);
console.log(table(['mode', 'n', 'share', 'mean dist', 'while retreating'], Object.entries(byMode).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => [k, v.length, pct(v.length, deaths.length), mean(v.map((d) => d.dist)).toFixed(0), pct(v.filter((d) => d.retreating).length, v.length)]), ['l', 'r', 'r', 'r', 'r']));
console.log('\nEscape-ability casts (a2 Lunar Step, a3 Veil): total vs during a retreat');
console.log(table(['slot', 'total casts', 'cast during retreat', 'share'], ['a2', 'a3'].map((s) => [s, totals.casts[s], totals.retreatCasts[s], pct(totals.retreatCasts[s], totals.casts[s])]), ['l', 'r', 'r', 'r']));
const withCast = episodes.filter((e) => e.casts.a2 + e.casts.a3 > 0).length;
console.log(`Retreat episodes in which at least one escape ability was cast: ${pct(withCast, episodes.length)}`);
if (OUT) writeFileSync(OUT, JSON.stringify({ episodes, deaths, totals }, null, 1));
