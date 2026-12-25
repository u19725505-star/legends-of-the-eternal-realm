// Live-site verification: fetches index.html from a deployed URL, then crawls every stylesheet, icon and
// ES module reachable from it (following import specifiers), and reports HTTP status + content type.
// It does NOT run the game in a browser; it proves that every file the game needs is actually served.
//
// Usage: node tests/tools/verify-live.mjs [baseUrl] [--expect <text-in-index.html>] [--retries N] [--delay seconds]
const args = process.argv.slice(2);
const flag = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const base = (args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--expect' && args[i - 1] !== '--retries' && args[i - 1] !== '--delay')
  || 'https://u19725505-star.github.io/legends-of-the-eternal-realm/').replace(/\/?$/, '/');
const expectText = flag('--expect', 'Legends of the Eternal Realm');
const retries = Number(flag('--retries', 1));
const delay = Number(flag('--delay', 20));

const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function get(url) {
  const res = await fetch(url, { redirect: 'follow', headers: { 'cache-control': 'no-cache' } });
  const text = await res.text();
  return { status: res.status, type: res.headers.get('content-type') || '', text, url: res.url };
}

async function crawl() {
  const problems = [];
  const seen = new Map();
  const index = await get(base);
  if (index.status !== 200) return { problems: [`index.html -> HTTP ${index.status}`], seen, index };
  if (!index.text.includes(expectText)) problems.push(`index.html does not contain "${expectText}" (stale deployment?)`);
  const queue = [];
  for (const m of index.text.matchAll(/(?:src|href)="([^"#]+)"/g)) if (!/^https?:|^mailto:|^data:/.test(m[1])) queue.push(new URL(m[1], base).href);
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    let r;
    try { r = await get(url); } catch (e) { problems.push(`${url} -> ${e.message}`); seen.set(url, { status: 0 }); continue; }
    seen.set(url, { status: r.status, type: r.type });
    if (r.status !== 200) { problems.push(`${url} -> HTTP ${r.status}`); continue; }
    if (url.endsWith('.js') && !/javascript|ecmascript/.test(r.type)) problems.push(`${url} served as "${r.type}" (browsers refuse ES modules with a non-JS MIME type)`);
    if (url.endsWith('.js')) {
      for (const m of r.text.matchAll(/(?:import|export)[^'"]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)|import\s+['"](\.[^'"]+)['"]/g)) {
        queue.push(new URL(m[1] || m[2] || m[3], url).href);
      }
    }
  }
  return { problems, seen, index };
}

let result;
for (let attempt = 1; attempt <= retries; attempt++) {
  try { result = await crawl(); } catch (e) { result = { problems: [`network error: ${e.message}`], seen: new Map() }; }
  if (!result.problems.length) break;
  if (attempt < retries) { console.log(`attempt ${attempt}/${retries} failed (${result.problems[0]}); retrying in ${delay}s...`); await sleep(delay); }
}
const files = [...result.seen.entries()];
console.log(`Checked ${files.length} files under ${base}`);
for (const [u, v] of files) console.log(`  ${v.status} ${v.type ? v.type.split(';')[0] : ''} ${u.replace(base, '')}`);
if (result.problems.length) {
  console.error('\nPROBLEMS:');
  for (const p of result.problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('\nOK: the site and all of its modules are being served.');
