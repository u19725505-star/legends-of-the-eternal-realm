// Optional tool: renders the real renderer on a real canvas (@napi-rs/canvas) and writes PNG screenshots.
// Usage: npm i --no-save @napi-rs/canvas && node tests/tools/render-screenshots.mjs   (SHOT_DIR=/some/dir)
// Output: phone/ipad/desktop gameplay shots, realm-<id>.png for every realm (1280x720, ~20 s into a match),
// realm-preview-<id>.png (realm-select thumbnails) and fx-styles-<id>.png (every zone/projectile/bolt style).
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const libDir = process.env.CANVAS_DIR || '/tmp/pw';
const { createCanvas } = require(require.resolve('@napi-rs/canvas', { paths: [libDir, process.cwd()] }));
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const R = join(ROOT, 'js') + '/';
const OUT = process.env.SHOT_DIR || '/tmp/shots';
const ONLY = process.env.REALM ? process.env.REALM.split(',') : null;
mkdirSync(OUT, { recursive: true });
globalThis.window = { devicePixelRatio: 1 };
globalThis.document = { createElement: () => createCanvas(10, 10) };
const { Renderer } = await import(R + 'render/renderer.js');
const { FxSystem } = await import(R + 'render/fx.js');
const { Match } = await import(R + 'game/match.js');
const { ARENA } = await import(R + 'game/arena.js');
const { castAbility, aimAt } = await import(R + 'game/abilities.js');
const { REALMS } = await import(R + 'data/realms.js');
const { drawRealmPreview } = await import(R + 'render/realm-art.js');

function makeRenderer(w, h, arena) {
  const cv = createCanvas(w, h);
  cv.clientWidth = w; cv.clientHeight = h;
  return { cv, r: new Renderer(cv, arena) };
}
const DT = 1 / 60;

/** Minimal stand-in for a Match, used if the real one throws (other engineers may be mid-edit). */
function fakeMatch(arena) {
  return {
    time: 20, state: 'fake', events: [],
    relic: { x: arena.relic.x, y: arena.relic.y, radius: arena.relic.zoneRadius, progress: [30, 12], status: 'attuning-player' },
    zones: [], projectiles: [], units: [],
    player: { x: arena.spawns[0][0].x + 200, y: 0, team: 0, alive: true, hp: 100, maxHp: 100, status: [] },
  };
}

// --- classic gameplay shots (default arena) ---
const sizes = { desktop: [1280, 720], phone: [844, 390], ipad: [1024, 768] };
for (const [name, [w, h]] of Object.entries(sizes)) {
  const { cv, r } = makeRenderer(w, h, ARENA);
  let m;
  try {
    m = new Match({ playerChampId: name === 'phone' ? 'thorne' : name === 'ipad' ? 'nyriel' : 'auren', seed: 5, difficulty: 'warrior', autopilot: true, cosmetics: { skinColor: null, trailColor: '#ff9b47' } });
  } catch (e) { console.log(name, 'Match failed:', e.message); continue; }
  const fx = new FxSystem();
  r.updateCamera(m, 0, true);
  let shot = 0;
  try {
    for (let i = 0; i < 60 * 60; i++) {
      m.update(DT, null);
      fx.consume(m.events, m); m.events.length = 0; fx.update(DT);
      if (i === 60 * 22) { // trigger a few showy abilities
        for (const u of m.units) { castAbility(m, u, 'ult', aimAt(u, u.x + 1, u.y)); castAbility(m, u, 'a1', aimAt(u, u.x + 100, u.y)); castAbility(m, u, 'a3', aimAt(u, u.x + 100, u.y)); }
        fx.consume(m.events, m); m.events.length = 0;
      }
      if (i === 5 || i === 60 * 12 || i === 60 * 22 + 10 || i === 60 * 40) {
        r.render(m, fx, DT);
        writeFileSync(`${OUT}/${name}-${shot++}.png`, cv.toBuffer('image/png'));
      }
    }
  } catch (e) { console.log(name, 'simulation failed:', e.message); }
  if (name === 'desktop') {
    const mm = createCanvas(176, 112);
    r.drawMinimap(mm, m);
    writeFileSync(`${OUT}/minimap.png`, mm.toBuffer('image/png'));
    r.renderBackdrop(0.016);
    writeFileSync(`${OUT}/backdrop.png`, cv.toBuffer('image/png'));
  }
  console.log(name, 'rendered; state', m.state, 'time', Math.round(m.time));
}

// --- every realm at desktop size ---
for (const realm of REALMS) {
  if (ONLY && !ONLY.includes(realm.id)) continue;
  const t0 = Date.now();
  const { cv, r } = makeRenderer(1280, 720, realm.arena);
  const tBuild = Date.now() - t0;
  let m; let fx = new FxSystem(); let real = true;
  try {
    m = new Match({ arena: realm.arena, playerChampId: 'auren', seed: 5, difficulty: 'warrior', autopilot: true });
    for (let i = 0; i < 60 * 20; i++) {
      m.update(DT, null);
      fx.consume(m.events, m); m.events.length = 0; fx.update(DT);
    }
  } catch (e) {
    real = false;
    console.log(realm.id, 'Match unavailable (' + e.message + ') - using a fake match');
    m = fakeMatch(realm.arena); fx = new FxSystem();
  }
  r.updateCamera(m, 0, true);
  r.render(m, fx, DT);
  writeFileSync(`${OUT}/realm-${realm.id}.png`, cv.toBuffer('image/png'));

  // minimap for the realm
  const mm = createCanvas(264, 168);
  r.drawMinimap(mm, m);
  writeFileSync(`${OUT}/minimap-${realm.id}.png`, mm.toBuffer('image/png'));

  // realm-select thumbnail
  const pv = createCanvas(320, 200);
  const t1 = Date.now();
  drawRealmPreview(pv, realm);
  writeFileSync(`${OUT}/realm-preview-${realm.id}.png`, pv.toBuffer('image/png'));

  // every new zone / projectile / bolt style on this realm's floor (fake match: independent of game logic)
  const fm = fakeMatch(realm.arena);
  const px = fm.player.x; const py = fm.player.y;
  fm.player.x = 0; fm.player.y = 0;
  const zs = ['strike', 'vent', 'sunburst', 'trap', 'flame', 'lattice', 'storm', 'tide', 'choir', 'slam', 'forge', 'salvo'];
  zs.forEach((style, i) => {
    const col = i % 6; const row = Math.floor(i / 6);
    const x = -450 + col * 180; const y = -130 + row * 230;
    const live = row === 1 && i % 2 === 0; // some styles shown in their telegraph phase
    fm.zones.push({ id: i + 1, style, x, y, r: style === 'choir' ? 90 : 70, delay: live ? 0.6 : 0, maxDelay: 1.2, duration: 3, maxDuration: 3, color: undefined, team: i % 2, age: 1.1 });
  });
  fm.zones.push({ id: 90, style: 'strike', x: 520, y: -130, r: 70, delay: 0.5, maxDelay: 1.3, duration: 1, maxDuration: 1, team: 1 });
  fm.zones.push({ id: 91, style: 'vent', x: 520, y: 100, r: 70, delay: 0.5, maxDelay: 1.3, duration: 1, maxDuration: 1, team: 1 });
  const ps = ['ember', 'arrow', 'orb', 'droplet', 'chain', 'wave', 'crescent', 'bolt'];
  ps.forEach((style, i) => {
    fm.projectiles.push({ x: -450 + i * 125, y: 240, dx: 1, dy: 0, radius: 9, color: ['#ff8a3a', '#ffd978', '#9b7dff', '#4fe0d2', '#c9ccd2', '#6fd8ff', '#b9a2ff', '#59d8ff'][i], style, src: { x: -450 + i * 125 - 140, y: 280 } });
  });
  const fx2 = new FxSystem();
  fx2.bolts = [{ pts: [{ x: -300, y: -320 }, { x: -150, y: -250 }, { x: 0, y: -330 }], color: '#9fe8ff', life: 0.25, max: 0.3 }];
  const big = makeRenderer(1280, 720, realm.arena);
  big.r.camera.x = 0; big.r.camera.y = 0;
  big.r.time = 3;
  big.r.render(fm, fx2, 0.0001);
  writeFileSync(`${OUT}/fx-styles-${realm.id}.png`, big.cv.toBuffer('image/png'));
  void px; void py;

  console.log(realm.id, real ? 'rendered' : 'rendered (fake match)', 'cache build', tBuild + 'ms, preview', (Date.now() - t1) + 'ms');
}
