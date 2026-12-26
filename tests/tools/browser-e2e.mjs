#!/usr/bin/env node
/**
 * Real-browser end-to-end check (Chromium through playwright-core). NOT part of `npm test`.
 *
 *   PW_DIR=/tmp/pw node tests/tools/browser-e2e.mjs [--url http://127.0.0.1:PORT/] [--out DIR] [--no-full-match]
 *
 * Without --url it serves the repository folder on a local port, so it tests exactly the code in this working tree
 * (what GitHub Pages would publish). With --url it tests that address instead (for example the live site).
 *
 * Browser: set CHROMIUM_PATH to a Chromium/Chrome binary, or PW_DIR to a folder whose node_modules holds playwright-core and
 * @sparticuz/chromium (the helper is unpacked with LD_LIBRARY_PATH=/tmp/al2023/lib if present). Otherwise the default Playwright
 * browser is used. Results are printed as PASS/FAIL lines; the exit code is 1 on any failure.
 *
 * What it covers: load without console errors or failed requests; title, tutorial entry, realm and champion selection; a live match
 * in each of the seven realms (pause, resume, forfeit, results, back to the title); one full match played to its natural result
 * with keyboard control and the saved progress after a reload; phone and tablet touch layouts with a real touch drag and tap.
 * It is a headless desktop Chromium: it is NOT iPad Safari, not a real touch device and not a human playthrough.
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REALMS } from '../../js/data/realms.js';
import { PLAYABLE_IDS } from '../../js/data/champions.js';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = resolve(opt('--out', '/tmp/e2e-shots'));
const FULL = !args.includes('--no-full-match');
let URL_BASE = opt('--url', null);

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serve() {
  const server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new globalThis.URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const file = normalize(join(ROOT, p));
      if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end('not found'); }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

async function launch() {
  const dir = process.env.PW_DIR;
  const req = createRequire(dir ? `${dir.replace(/\/$/, '')}/` : `${ROOT}/`);
  const { chromium } = req('playwright-core');
  let executablePath = process.env.CHROMIUM_PATH;
  let launchArgs = ['--no-sandbox'];
  if (!executablePath && dir) {
    process.env.AWS_EXECUTION_ENV = process.env.AWS_EXECUTION_ENV || 'AWS_Lambda_nodejs20.x';
    const mod = req('@sparticuz/chromium');
    const helper = mod.default || mod;
    executablePath = await helper.executablePath();
    launchArgs = helper.args;
    if (existsSync('/tmp/al2023/lib')) process.env.LD_LIBRARY_PATH = `/tmp/al2023/lib:${process.env.LD_LIBRARY_PATH || ''}`;
  }
  return chromium.launch({ executablePath, args: launchArgs, headless: true });
}

/** Collects problems on a page: console errors, uncaught exceptions, failed or 4xx/5xx requests. */
function watch(page, tag) {
  const bad = [];
  page.on('console', (m) => { if (m.type() === 'error') bad.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => bad.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => bad.push(`requestfailed: ${r.url()} ${r.failure() && r.failure().errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) bad.push(`HTTP ${r.status()}: ${r.url()}`); });
  return { bad, report(label) { check(`${tag}: no console errors, exceptions or failed requests ${label}`, bad.length === 0, bad.slice(0, 3).join(' | ')); bad.length = 0; } };
}

const visible = (page, sel) => page.locator(sel).first().isVisible().catch(() => false);
const click = (page, sel) => page.locator(`${sel}:visible`).first().click({ timeout: 8000 });

async function toMatch(page, realmId, champ, diff = 'initiate') {
  await click(page, '[data-action="play"]');
  await click(page, `[data-realm="${realmId}"]`);
  await click(page, '[data-action="to-select"]');
  await click(page, `[data-champ="${champ}"]`);
  await click(page, `[data-diff="${diff}"]`);
  await click(page, '[data-action="to-intro"]');
  await click(page, '[data-action="start-match"]');
}

async function main() {
  await mkdir(OUT, { recursive: true });
  let server = null;
  if (!URL_BASE) { ({ server, url: URL_BASE } = await serve()); }
  console.log(`Testing ${URL_BASE}; screenshots in ${OUT}`);
  const browser = await launch();
  console.log(`Browser: ${browser.version()} (headless Chromium, desktop; not Safari, not a touch device)`);

  /* ---------- desktop: load, menus, each realm ---------- */
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const w = watch(page, 'desktop');
  await page.goto(URL_BASE, { waitUntil: 'load' });
  await page.waitForSelector('#screen-title:not(.hidden)', { timeout: 10000 }).catch(() => {});
  check('title screen visible after load', await visible(page, '#screen-title'));
  check('page title is set', /Eternal Realm/i.test(await page.title()), await page.title());
  await page.screenshot({ path: `${OUT}/01-title.png` });
  w.report('on load');

  await click(page, '[data-action="play"]');
  check('realm selection lists all seven realms', (await page.locator('[data-realm]').count()) === REALMS.length, String(await page.locator('[data-realm]').count()));
  await page.screenshot({ path: `${OUT}/02-realms.png` });
  await click(page, '[data-action="back-title"]');

  for (let i = 0; i < REALMS.length; i++) {
    const realm = REALMS[i];
    const champ = PLAYABLE_IDS[i % PLAYABLE_IDS.length];
    await toMatch(page, realm.id, champ);
    await page.waitForFunction(() => !document.getElementById('hud').classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {});
    check(`${realm.id}/${champ}: HUD visible after starting a match`, await visible(page, '#hud'));
    await sleep(4500); // countdown (3.5 s) plus a second of play
    await page.keyboard.down('KeyD'); await sleep(900); await page.keyboard.up('KeyD');
    await page.screenshot({ path: `${OUT}/realm-${realm.id}.png` });
    if (i === 0) {
      await page.keyboard.press('Escape');
      await sleep(250);
      check('Escape opens the pause overlay', !(await page.locator('#overlay-pause').evaluate((e) => e.classList.contains('hidden'))));
      await page.screenshot({ path: `${OUT}/pause.png` });
      await page.keyboard.press('Escape');
      await sleep(250);
      check('Escape again resumes', await page.locator('#overlay-pause').evaluate((e) => e.classList.contains('hidden')));
    }
    await page.keyboard.press('Escape');
    await click(page, '[data-action="forfeit"]');
    await page.waitForSelector('#screen-results:not(.hidden)', { timeout: 8000 }).catch(() => {});
    check(`${realm.id}: forfeit shows the results screen`, await visible(page, '#screen-results'), (await page.locator('#results-body').innerText().catch(() => '')).slice(0, 60).replace(/\n/g, ' '));
    if (i === 0) await page.screenshot({ path: `${OUT}/results-defeat.png` });
    await click(page, '[data-action="back-title"]');
    w.report(`(${realm.id} match)`);
  }

  /* ---------- menus: profile, codex, settings, how to play, tutorial entry ---------- */
  for (const [action, sel] of [['profile', '#screen-profile'], ['codex', '#screen-codex'], ['settings', '#screen-settings'], ['howto', '#screen-howto']]) {
    await click(page, `[data-action="${action}"]`);
    check(`${action} screen opens`, await visible(page, sel));
    await page.screenshot({ path: `${OUT}/menu-${action}.png` });
    await click(page, `${sel} [data-action="back-title"]`);
  }
  await click(page, '[data-action="tutorial"]');
  await page.waitForFunction(() => !document.getElementById('hud').classList.contains('hidden') || !document.getElementById('screen-intro').classList.contains('hidden'), null, { timeout: 8000 }).catch(() => {});
  const inIntro = await visible(page, '#screen-intro');
  if (inIntro) await click(page, '[data-action="start-match"]');
  await sleep(5000);
  check('tutorial match starts', await visible(page, '#hud'));
  await page.screenshot({ path: `${OUT}/tutorial.png` });
  await page.keyboard.press('Escape');
  await click(page, '[data-action="forfeit"]').catch(() => {});
  await page.waitForSelector('#screen-results:not(.hidden)', { timeout: 8000 }).catch(() => {});
  await click(page, '[data-action="back-title"]').catch(() => {});
  w.report('(menus and tutorial)');

  /* ---------- one full match played to its natural end ---------- */
  if (FULL) {
    const t0 = Date.now();
    await toMatch(page, 'dawnspire', 'auren', 'initiate');
    await sleep(4200);
    await page.keyboard.down('KeyD'); await sleep(2400); await page.keyboard.up('KeyD'); // walk to the circle, allies do the rest
    let ended = false;
    for (let s = 0; s < 400 && !ended; s++) {
      await sleep(1000);
      ended = await visible(page, '#screen-results');
      if (!ended && s % 40 === 20) await page.screenshot({ path: `${OUT}/full-match-${s}.png` });
    }
    const body = (await page.locator('#results-body').innerText().catch(() => '')).replace(/\n+/g, ' ');
    check('a full match reaches its natural end and shows results', ended, `${Math.round((Date.now() - t0) / 1000)} s; ${body.slice(0, 90)}`);
    check('results show a verdict and match statistics', /Victory|Defeat/.test(body) && /XP/i.test(body), body.slice(0, 60));
    await page.screenshot({ path: `${OUT}/results-natural.png` });
    const before = await page.evaluate(() => JSON.parse(localStorage.getItem('eternalrealm.save') || '{}'));
    check('progress was saved to localStorage', before.stats && before.stats.matches >= 1, `matches ${before.stats && before.stats.matches}, xp ${before.profile && before.profile.xp}`);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#screen-title:not(.hidden)', { timeout: 8000 }).catch(() => {});
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('eternalrealm.save') || '{}'));
    check('progress persists after a reload', after.stats && after.stats.matches === before.stats.matches && after.profile.xp === before.profile.xp);
    await page.screenshot({ path: `${OUT}/title-after-reload.png` });
    w.report('(full match and reload)');
  }
  await ctx.close();

  /* ---------- phone and tablet touch layouts ---------- */
  const devices = [
    ['phone-landscape', { width: 844, height: 390 }, 3],
    ['phone-portrait', { width: 390, height: 844 }, 3],
    ['tablet-landscape', { width: 1180, height: 820 }, 2],
  ];
  for (const [name, viewport, dpr] of devices) {
    const c = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: dpr });
    const p = await c.newPage();
    const ww = watch(p, name);
    await p.goto(URL_BASE, { waitUntil: 'load' });
    await p.waitForSelector('#screen-title:not(.hidden)', { timeout: 10000 }).catch(() => {});
    await p.screenshot({ path: `${OUT}/${name}-title.png` });
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    check(`${name}: title has no horizontal overflow`, !overflow);
    await toMatch(p, 'stormcrown', 'zephyra').catch(async (e) => { check(`${name}: menu navigation by clicking`, false, e.message.slice(0, 80)); });
    await sleep(4500);
    check(`${name}: HUD visible`, await visible(p, '#hud'));
    // real touch drag on the left half (virtual joystick) through the DevTools protocol
    const cdp = await c.newCDPSession(p);
    const y = Math.round(viewport.height * 0.7);
    const x0 = Math.round(viewport.width * 0.15);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + 60, y, id: 1 }] });
    await sleep(300);
    const joy = await p.locator('#joystick').evaluate((e) => e.classList.contains('active')).catch(() => false);
    await p.screenshot({ path: `${OUT}/${name}-match.png` });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    check(`${name}: touch drag shows the joystick`, joy);
    const btn = p.locator('#btn-basic');
    const box = await btn.boundingBox();
    check(`${name}: attack button is at least 44 px and inside the viewport`, box && box.width >= 44 && box.height >= 44 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1, box ? `${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.x)},${Math.round(box.y)}` : 'no box');
    if (box) await p.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await sleep(200);
    const abilityButtons = await p.locator('.ability-btn, [data-slot]').count();
    check(`${name}: ability buttons are rendered`, abilityButtons >= 4, String(abilityButtons));
    ww.report('');
    await c.close();
  }

  await browser.close();
  if (server) server.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed of ${results.length} checks.`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('E2E crashed:', e); process.exit(2); });
