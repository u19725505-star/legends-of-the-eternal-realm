#!/usr/bin/env node
/**
 * Independent recomputation of the Step 3 champion-audit tables from the raw compressed run files in docs/reports/balance/.
 * NOT part of `npm test`. It shares no analysis code with champion-audit.mjs (own pair, swap, regression and ratio code), so agreement
 * between the two is a real cross-check of the statistics (not of the simulation itself: re-run balance-sim.mjs for the digests).
 *   node tests/tools/verify-step3-report.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
const D = new URL('../../docs/reports/balance/', import.meta.url).pathname;
const load = (prefix) => readdirSync(D).filter((f) => f.startsWith(prefix) && f.endsWith('.json.gz')).flatMap((f) => JSON.parse(gunzipSync(readFileSync(D + f))).rows);
const CH = ['dunmar','auren','thorne','zephyra','ilyra','sorrel','nyriel'];
const ci = (v) => { const n = v.length, m = v.reduce((a,b)=>a+b,0)/n; const sd = Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/(n-1)); return [m, 1.96*sd/Math.sqrt(n), n]; };
function pairs(rows) {
  const g = new Map();
  for (const r of rows) { if (!r.ok) continue; const k = `${r.baseSeed}|${r.realmId}|${r.pair}`; (g.get(k) || g.set(k, []).get(k)).push(r); }
  const out = [];
  for (const [k, a] of g) { if (a.length !== 2) throw new Error('pair size ' + a.length + ' ' + k);
    const h0 = a.find(r=>!r.swapped), h1 = a.find(r=>r.swapped);
    if (JSON.stringify(h0.comps[0]) !== JSON.stringify(h1.comps[1]) || JSON.stringify(h0.comps[1]) !== JSON.stringify(h1.comps[0])) throw new Error('comp mismatch');
    const winsA = (h0.winner === 0) + (h1.winner === 1);
    out.push({ A: h0.comps[0], B: h0.comps[1], sA: winsA / 2, roles: h0.roles, seed: h0.baseSeed, realm: h0.realmId, k }); }
  return out;
}
function adj(ps, c) { const v = []; for (const p of ps) { const a = p.A.includes(c), b = p.B.includes(c); if (a === b) continue; v.push(a ? p.sA : 1 - p.sA); } const [m, h, n] = ci(v); return `${(100*m).toFixed(1)} ±${(100*h).toFixed(1)} (n=${n})`; }
const all = (name, rows) => { const ps = pairs(rows); console.log(`\n${name}: ${rows.length} matches, ${ps.length} pairs, errors=${rows.filter(r=>!r.ok||r.invalid).length}`); for (const c of CH) console.log('  ', c.padEnd(8), adj(ps, c)); return ps; };
const e1 = load('step3-raw-e1-');
const ps = all('E1', e1);
for (const s of [1000, 2000]) { const sub = ps.filter(p=>p.seed===s); console.log(' seed', s, CH.map(c=>c+' '+adj(sub,c).split(' ')[0]).join(', ')); }
// sides + endings
const rr = e1.filter(r=>r.ok);
console.log('E1 team0 win', (rr.filter(r=>r.winner===0).length/rr.length*100).toFixed(1), 'relic share', (rr.filter(r=>r.reason==='relic').length/rr.length*100).toFixed(1), 'invalid', e1.filter(r=>r.invalid).length);
for (const f of ['aggressive','defensive','objective']) all('E2 '+f, load('step3-raw-e2-'+f));
all('E7', load('step3-raw-e7-')); all('E8', load('step3-raw-e8-'));
// E2a champion x role in E1
console.log('\nE2a champ x role (E1)');
for (const c of CH) { const cells = {}; for (const p of ps) { const a = p.A.indexOf(c), b = p.B.indexOf(c); if ((a>=0)===(b>=0)) continue; const slot = a>=0?a:b; (cells[p.roles[slot]] ||= []).push(a>=0?p.sA:1-p.sA); } console.log('  ', c.padEnd(8), Object.entries(cells).sort().map(([k,v])=>k+' '+(100*ci(v)[0]).toFixed(1)+' n'+v.length).join(' | ')); }
// E3
const e3 = load('step3-raw-e3-'); const bases = new Map();
for (const r of e3) { if (!r.ok) continue; const k = r.cf.key; (bases.get(k) || bases.set(k, []).get(k)).push(r); }
const eff = Object.fromEntries(CH.map(c=>[c,[]])), effND = Object.fromEntries(CH.map(c=>[c,[]]));
let bad = 0;
for (const [k, a] of bases) { if (a.length !== 7) { bad++; continue; } const w = a.map(r => r.winner === r.cf.team ? 1 : 0); const mu = w.reduce((x,y)=>x+y,0)/7;
  a.forEach((r,i)=>{ eff[r.cf.champ].push(w[i]-mu); if(!r.cf.dupSame) effND[r.cf.champ].push(w[i]-mu); }); }
console.log(`\nE3: ${e3.length} matches, ${bases.size} bases, incomplete bases ${bad}, errors ${e3.filter(r=>!r.ok||r.invalid).length}`);
for (const c of CH) { const [m,h]=ci(eff[c]); const [m2,h2]=ci(effND[c]); console.log('  ', c.padEnd(8), (100*m).toFixed(1), '±'+(100*h).toFixed(1), '| no same-team dup', (100*m2).toFixed(1), '±'+(100*h2).toFixed(1)); }
// exact share
let same = 0, tot = 0, casts = 0;
for (const r of e1) for (const u of r.audit.units) for (const s of ['a1','a2','a3','ult']) { same += u.dmgSame[s]; tot += u.dmg[s]; }
console.log(`\nexact (same-tick) share of ability damage: ${(100*same/tot).toFixed(1)}%  (${same.toFixed(0)} of ${tot.toFixed(0)})`);
// E6 circle share, per appearance
const agg = Object.fromEntries(CH.map(c=>[c,{al:0,ci:0,d:0,n:0,deaths:0,shield:0,absorbed:0,heal:0,dmg:0}]));
for (const r of e1) for (const u of r.audit.units) { const a=agg[u.champId]; a.al+=u.alive; a.ci+=u.circle; a.n++; a.deaths+=u.stats.deaths; a.shield+=u.shield.granted; a.absorbed+=u.shield.absorbed; a.heal+=u.heal.eff; a.dmg+=u.stats.damage; }
console.log('E6 (E1 data):'); for (const c of CH) { const a=agg[c]; console.log('  ', c.padEnd(8), 'n', a.n, 'circle', (100*a.ci/a.al).toFixed(0)+'%', 'deaths/min', (a.deaths/(a.al/60)).toFixed(2), 'dmg', (a.dmg/a.n).toFixed(0), 'heal', (a.heal/a.n).toFixed(0), 'shield', (a.shield/a.n).toFixed(0), 'absorbed%', a.shield?(100*a.absorbed/a.shield).toFixed(0):'-'); }

// ---- E3 with the tool's definition (baseline = mean of the variants that pass the filter; >=2 variants)
function e3eff(filterV, filterB = () => true) {
  const out = Object.fromEntries(CH.map(c=>[c,[]]));
  for (const [k, a] of bases) { if (!filterB(a[0])) continue; const use = a.filter(filterV); if (use.length < 2) continue;
    const w = use.map(r => r.winner === r.cf.team ? 1 : 0), mu = w.reduce((x,y)=>x+y,0)/w.length;
    use.forEach((r,i)=>out[r.cf.champ].push(w[i]-mu)); }
  return out;
}
console.log('\nE3 tool-definition, no same-team dup:');
const nd = e3eff(r => !r.cf.dupSame);
for (const c of CH) { const [m,h,n]=ci(nd[c]); console.log('  ', c.padEnd(8), (100*m).toFixed(1), '±'+(100*h).toFixed(1), 'n', n); }
console.log('E3 by role (no dup):');
for (const role of ['objective','aggressive','defensive']) { const e = e3eff(r=>!r.cf.dupSame, r=>r.roles[r.cf.slot]===role); console.log('  ', role, CH.map(c=>{const [m,h,n]=ci(e[c]); return c+' '+(100*m).toFixed(0)+'±'+(100*h).toFixed(0)+'('+n+')';}).join(' ')); }

console.log('\nE5 champion x realm (E1 pairs)');
const realms=[...new Set(ps.map(p=>p.realm))];
console.log('realms', realms.join(','));
let excl=0, cells=0;
for (const c of CH) { const out=[]; for (const re of realms) { const v=[]; for (const p of ps) { if (p.realm!==re) continue; const a=p.A.includes(c), b=p.B.includes(c); if (a===b) continue; v.push(a?p.sA:1-p.sA);} const [m,h,n]=ci(v); cells++; if (Math.abs(m-0.5)>h) excl++; out.push((100*m).toFixed(0)+'('+n+')'); } console.log('  ',c.padEnd(8), out.join(' ')); }
console.log('cells', cells, 'excluding 50:', excl);

console.log('\nE4 independent logistic fit (unregularised, reference champion dropped, centred):');
{
const e4rows=readdirSync(D).filter(f=>f.startsWith('step3-raw-e1-')).flatMap(f=>JSON.parse(gunzipSync(readFileSync(D+f))).rows).filter(r=>r.ok);
const CH4=['auren','nyriel','thorne','sorrel','zephyra','ilyra','dunmar'];
// drop last champion (dunmar) as reference; features: presence team0 - team1 ; intercept
const X=e4rows.map(r=>{const f=CH4.slice(0,6).map(c=>(r.comps[0].includes(c)?1:0)-(r.comps[1].includes(c)?1:0)); return [1,...f];});
const y=e4rows.map(r=>r.winner===0?1:0);
const k=7; let b=new Array(k).fill(0);
function solve4(A,v){const n=v.length;const M=A.map((r,i)=>[...r,v[i]]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];for(let r=0;r<n;r++){if(r===c)continue;const f=M[r][c]/M[c][c];for(let j=c;j<=n;j++)M[r][j]-=f*M[c][j];}}return M.map((r,i)=>r[n]/r[i]);}
for(let it=0;it<30;it++){const g=new Array(k).fill(0),H=Array.from({length:k},()=>new Array(k).fill(0));
 X.forEach((x,i)=>{const p=1/(1+Math.exp(-x.reduce((s,v,j)=>s+v*b[j],0)));const w=p*(1-p);for(let a=0;a<k;a++){g[a]+=x[a]*(y[i]-p);for(let c=0;c<k;c++)H[a][c]+=w*x[a]*x[c];}});
 const st=solve4(H,g);b=b.map((v,j)=>v+st[j]);}
const coef=[...b.slice(1),0]; const mu=coef.reduce((a,c)=>a+c,0)/7;
console.log('intercept',b[0].toFixed(3),'p',(100/(1+Math.exp(-b[0]))).toFixed(1));
CH4.forEach((c,i)=>console.log(c.padEnd(8),(coef[i]-mu).toFixed(3),'linear25x',(25*(coef[i]-mu)).toFixed(1),'exact logistic from 50%',(100/(1+Math.exp(-(coef[i]-mu)))-50).toFixed(1)));

}
