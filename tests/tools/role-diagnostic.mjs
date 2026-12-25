#!/usr/bin/env node
/**
 * AI role diagnostic (Phase 3 investigation). READ-ONLY and NOT part of `npm test`: it changes no game file and no game value.
 * It samples every unit's AI state each tick of the same paired Warrior matches used by champion-audit.mjs and reports, per champion
 * and per AI role: how the unit spends its alive time (AI mode), how much of it inside the Relic circle, the mean distance from the
 * circle, and (Ilyra) how often her support-follow goal points at an ally that is itself retreating to its ward.
 *
 *   node tests/tools/role-diagnostic.mjs [--pairs 20] [--base-seed 1000] [--realms a,b] [--out FILE.json]
 */
import { writeFileSync } from 'node:fs';
import { CHAMPIONS, PLAYABLE_IDS } from '../../js/data/champions.js';
import { REALMS } from '../../js/data/realms.js';
import { DT, describeMatch, runMatch, table } from './balance-sim.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const PAIRS = Number(opt('--pairs', 20));
const BASE = Number(opt('--base-seed', 1000));
const REALM_IDS = opt('--realms', REALMS.map((r) => r.id).join(',')).split(',');
const OUT = opt('--out', null);
const MODES = ['capture', 'fight', 'guard', 'hunt', 'patrol', 'retreat', 'support'];
const ROLES = ['objective', 'aggressive', 'defensive'];

const cells = new Map(); // champ|role -> accumulators
const cell = (c, r) => {
  const k = `${c}|${r}`;
  if (!cells.has(k)) cells.set(k, { n: 0, alive: 0, circle: 0, dist: 0, modes: Object.fromEntries(MODES.map((m) => [m, 0])), modeCircle: Object.fromEntries(MODES.map((m) => [m, 0])), supportAlly: 0, supportAllyRetreating: 0, retreatDist: 0, retreatSec: 0 });
  return cells.get(k);
};

function observer() {
  const seen = new Set();
  return {
    onTick(m) {
      if (m.state !== 'running') return;
      const r = m.relic;
      for (const u of m.units) {
        if (!u.alive || !u.ai) continue;
        const c = cell(u.champId, u.ai.role);
        if (!seen.has(u.id)) { seen.add(u.id); c.n++; }
        const d = Math.hypot(u.x - r.x, u.y - r.y);
        const inside = d <= r.radius + u.radius * 0.3;
        c.alive += DT;
        c.dist += d * DT;
        if (inside) c.circle += DT;
        const mode = u.ai.mode || 'none';
        if (mode in c.modes) { c.modes[mode] += DT; if (inside) c.modeCircle[mode] += DT; }
        if (mode === 'retreat') { c.retreatSec += DT; c.retreatDist += d * DT; }
        if (mode === 'support' && u.ai.goal) {
          // which ally is the support goal pointing at? (nearest living ally to the goal point)
          let best = null;
          let bd = Infinity;
          for (const a of m.units) {
            if (a === u || !a.alive || a.team !== u.team) continue;
            const dd = Math.hypot(a.x - u.ai.goal.x, a.y - u.ai.goal.y);
            if (dd < bd) { bd = dd; best = a; }
          }
          if (best) { c.supportAlly += DT; if (best.ai && best.ai.retreating) c.supportAllyRetreating += DT; }
        }
      }
    },
  };
}

const jobs = [];
for (const realmId of REALM_IDS) for (let p = 0; p < PAIRS; p++) for (const half of [0, 1]) jobs.push(describeMatch(BASE, realmId, 'warrior', 2 * p + half));
let bad = 0;
jobs.forEach((d, i) => {
  const rec = runMatch(d, observer());
  if (!rec.ok || rec.invalid) bad++;
  if ((i + 1) % 100 === 0) console.error(`  ${i + 1}/${jobs.length}`);
});

const pct = (v, t) => (t ? `${(100 * v / t).toFixed(0)}%` : '-');
console.log(`ROLE DIAGNOSTIC: ${jobs.length} Warrior matches (${REALM_IDS.length} realms x ${PAIRS} pairs x 2 halves, base seed ${BASE}); matches with errors/invalid state: ${bad}. AI-vs-AI only; no human involved.`);
console.log('\nPer champion and AI role: share of ALIVE time in each AI mode; circle% = share of alive time inside the Relic circle; dist = mean distance from the Relic centre (units).');
const rows = [];
for (const c of PLAYABLE_IDS) {
  for (const role of ROLES) {
    const a = cells.get(`${c}|${role}`);
    if (!a || !a.alive) continue;
    rows.push([CHAMPIONS[c].name, role, a.n, pct(a.circle, a.alive), (a.dist / a.alive).toFixed(0), ...MODES.map((m) => pct(a.modes[m], a.alive))]);
  }
}
console.log(table(['champion', 'role', 'units', 'circle%', 'dist', ...MODES], rows, ['l', 'l', 'r', 'r', 'r', ...MODES.map(() => 'r')]));
console.log('\nCircle share WITHIN each mode (how much of the time in that mode is spent inside the circle):');
const rows2 = [];
for (const c of PLAYABLE_IDS) for (const role of ROLES) {
  const a = cells.get(`${c}|${role}`);
  if (!a || !a.alive) continue;
  rows2.push([CHAMPIONS[c].name, role, ...MODES.map((m) => pct(a.modeCircle[m], a.modes[m]))]);
}
console.log(table(['champion', 'role', ...MODES], rows2, ['l', 'l', ...MODES.map(() => 'r')]));
console.log('\nRetreat distance (mean distance from the circle while retreating) and Ilyra support-follow target:');
const rows3 = [];
for (const c of PLAYABLE_IDS) {
  const t = { alive: 0, retreatSec: 0, retreatDist: 0, sup: 0, supRet: 0 };
  for (const role of ROLES) { const a = cells.get(`${c}|${role}`); if (!a) continue; t.alive += a.alive; t.retreatSec += a.retreatSec; t.retreatDist += a.retreatDist; t.sup += a.supportAlly; t.supRet += a.supportAllyRetreating; }
  rows3.push([CHAMPIONS[c].name, pct(t.retreatSec, t.alive), t.retreatSec ? (t.retreatDist / t.retreatSec).toFixed(0) : '-', pct(t.sup, t.alive), t.sup ? pct(t.supRet, t.sup) : '-']);
}
console.log(table(['champion', 'retreat share of alive', 'mean dist while retreating', 'support-follow share of alive', 'of which following a RETREATING ally'], rows3, ['l', 'r', 'r', 'r', 'r']));
if (OUT) writeFileSync(OUT, JSON.stringify([...cells.entries()], null, 1));
