// Optional tool: renders the real renderer on a real canvas (@napi-rs/canvas) and writes PNG screenshots.
// Usage: npm i --no-save @napi-rs/canvas && node tests/tools/render-screenshots.mjs   (SHOT_DIR=/some/dir)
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
mkdirSync(OUT, { recursive: true });
globalThis.window = { devicePixelRatio: 1 };
globalThis.document = { createElement: () => createCanvas(10, 10) };
const { Renderer } = await import(R + 'render/renderer.js');
const { FxSystem } = await import(R + 'render/fx.js');
const { Match } = await import(R + 'game/match.js');
const { ARENA } = await import(R + 'game/arena.js');
const { castAbility, aimAt } = await import(R + 'game/abilities.js');

function makeRenderer(w, h) {
  const cv = createCanvas(w, h);
  cv.clientWidth = w; cv.clientHeight = h;
  return { cv, r: new Renderer(cv, ARENA) };
}
const DT = 1 / 60;
const sizes = { desktop: [1280, 720], phone: [844, 390], ipad: [1024, 768] };
for (const [name, [w, h]] of Object.entries(sizes)) {
  const { cv, r } = makeRenderer(w, h);
  const m = new Match({ playerChampId: name === 'phone' ? 'thorne' : name === 'ipad' ? 'nyriel' : 'auren', seed: 5, difficulty: 'warrior', autopilot: true, cosmetics: { skinColor: null, trailColor: '#ff9b47' } });
  const fx = new FxSystem();
  r.updateCamera(m, 0, true);
  let shot = 0;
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
  if (name === 'desktop') {
    const mm = createCanvas(176, 112);
    r.drawMinimap(mm, m);
    writeFileSync(`${OUT}/minimap.png`, mm.toBuffer('image/png'));
    r.renderBackdrop(0.016);
    writeFileSync(`${OUT}/backdrop.png`, cv.toBuffer('image/png'));
  }
  console.log(name, 'rendered; state', m.state, 'time', Math.round(m.time));
}
