# Technical Architecture

Plain HTML5 + CSS3 + JavaScript ES modules + Canvas 2D. **No runtime dependencies**, no bundler, no backend. The repository
root is the deployable site (GitHub Pages serves it directly; `.nojekyll` is present). `jsdom` is a *dev-only* dependency
used by the browser-flow test.

```
index.html            page shell: canvas, HUD, tutorial hint, every screen (shown/hidden by CSS classes)
css/style.css         theme, layouts, realm cards, touch layout, responsive rules
assets/favicon.svg    only static asset (all art is procedural)
js/
  main.js             Game class: wiring, fixed-timestep loop, navigation, settings, tutorial, match lifecycle
  core/
    util.js           math, seeded RNG, formatting, colours
    storage.js        versioned LocalStorage wrapper: migrations (v1 -> v2), backup, export/import, in-memory fallback
    input.js          keyboard / mouse / virtual joystick / ability buttons -> "intent" object
    audio.js          procedural WebAudio: master / effects / ambience channels, per-realm soundscapes
  data/               (pure data, no DOM)
    champions.js      the seven champions: stats, basic attack, 3 abilities + ultimate, passive
    realms.js         the seven realms: lore, theme, arena layout, terrain, signature mechanic
    lore.js           factions, antagonist, tips, arena intro builder
    tutorial.js       tutorial steps and TutorialTracker
    progression-data.js  difficulty presets, cosmetics, achievements, challenges, level curves
  game/               (pure simulation: no DOM, runs in Node)
    arena.js          getArena(), collision helpers, line-of-sight
    combat.js         units, statuses, damage/heal/shield, dashes (incl. leaps), channels, projectiles, zones, revive
    abilities.js      basicAttack / castAbility + the implementation of all 28 abilities
    ai.js             roles, target selection, steering (pillars + lava), telegraph dodging, per-champion ability rules
    realm-mechanics.js  terrain effects (mist, bramble, bloom, lava, current) and mechanics (sunburst, storm, vents)
    match.js          Match state machine: teams, countdown, Relic logic, win/lose, results
  systems/
    progression.js    profile, XP/levels, mastery, achievements, challenges, cosmetics, history, realm records, codex
  render/
    renderer.js       camera, cached realm art, Relic, zones, projectiles, overlays, minimap
    realm-art.js      one procedural builder per realm, obstacles, animated terrain, ambient particles, previews
    champion-art.js   procedural art + animations for the seven champions, health bars, status pips
    fx.js             particles, rings, slashes, lightning bolts, floating numbers, screen shake (event-driven)
  ui/
    ui.js             screens (realms, champions, intro, codex tabs, settings, profile, results) and the HUD updater
tests/                node:test suites (106 tests) + tools (screenshots, live-site verifier)
.github/workflows/pages.yml   test, verify live site, optional Actions deployment
```

## Layering

`data/` → `game/` (simulation) → `render/` and `ui/` read simulation state; `main.js` wires everything. The simulation never
touches the DOM or canvas, so every rule is unit-testable headless. Rendering consumes `match.events` through `FxSystem`, which never
feeds back into the simulation.

## Simulation loop

Fixed 60 Hz step with an accumulator (max 5 steps per frame). Per step: AI/player intent → movement/abilities → motion
(dashes, knock-backs) → unit collisions → projectiles → zones → **realm mechanics** → Relic → end check. All randomness goes through a
seeded RNG owned by the match, so a seeded match replays identically (used by tests).

## Data-driven realms

A realm entry provides `arena` (bounds, Relic, wards, spawns, circular obstacles, terrain circles, mechanic) and `theme`.
`Renderer.setArena()` rebuilds a cached offscreen background (capped at ~9 M pixels for iOS Safari). `realm-mechanics.js` interprets
terrain types and mechanic types. Neutral hazards are zones with `team: -1` and no source, so they hurt both teams and show a telegraph.
To add a realm: add an entry to `realms.js`, add a builder to `realm-art.js`; geometry/symmetry/navigation tests cover it automatically.

## Persistence

`SaveStore` wraps LocalStorage with `SAVE_VERSION = 2`. `migrations[1]` upgrades v1 saves (adds realm records, codex, audio settings,
history realm) and `mergeDefaults` fills any missing keys (e.g. mastery for the four new champions). Corrupt or newer saves are copied to
`eternalrealm.save.backup`; Settings offers export, import and "restore backup". Without LocalStorage the game falls back to memory.

## Input

Keyboard (WASD/arrows, Q/E/F/R or 1–4, Space, Esc/P), mouse aim (listeners on `window`, so the invisible touch layer never swallows
clicks), floating joystick, hold-to-attack and tap/drag-to-aim ability buttons. Touch auto-aims at the nearest enemy; point abilities
clamp to range. Scrolling, zoom and text selection are blocked only while `body.playing`.

## Deployment

The site is static and hosted primarily on **Render** (free Static Site, `render.yaml`): the build stages `index.html`, `css`, `js`, `assets` into `dist/`,
and `autoDeployTrigger: checksPass` deploys `main` only after the GitHub `test` check passes. With the repository variable `RENDER_URL` set, the
`verify-render` CI job crawls the Render site. GitHub Pages remains a legacy fallback. GitHub Pages currently publishes `main` (/ root) via "Deploy from a branch". The workflow runs `npm run check` and
`npm test`, then `tests/tools/verify-live.mjs` crawls the live site until it serves the new build. The optional `deploy` job
publishes through Actions when the repository variable `PAGES_MODE=actions` and Pages Source = GitHub Actions. All asset paths are relative, so the
project-site sub-path (`/legends-of-the-eternal-realm/`) works.

## Error handling

`window.onerror` / `unhandledrejection` show a recovery overlay after repeated failures; progress is saved after every match and every
setting change. Missing DOM ids throw early (`el()` helper) and are caught by a static test.
