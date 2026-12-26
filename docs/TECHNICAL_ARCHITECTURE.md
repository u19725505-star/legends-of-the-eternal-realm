# Technical Architecture

Legends of the Eternal Realm is a static browser game built with HTML5, CSS3, JavaScript ES modules, Canvas 2D, and Web Audio. The game has **no runtime package dependencies, no bundler, and no game backend**. The only package dependency is `jsdom`, used by development tests.

## Source layout

```
index.html
css/style.css
assets/favicon.svg
js/
  main.js                 Game orchestration, navigation, fixed-step loop, settings and match lifecycle
  core/
    util.js                Math, seeded RNG, formatting and colours
    storage.js             Versioned local saves, migration, backup and export/import
    input.js               Keyboard, mouse, virtual joystick and touch ability controls
    audio.js               Web Audio effects and per-realm ambience
  data/
    champions.js           Seven champion definitions and kits
    realms.js              Seven arena layouts, themes and mechanics
    lore.js                Factions, story, tips and realm introductions
    tutorial.js            Guided tutorial steps and tracker
    progression-data.js    Difficulty, cosmetics, achievements, challenges and level curves
  game/
    arena.js               Arena geometry, collision and line-of-sight
    combat.js              Units, damage, healing, shields, projectiles, zones and movement
    abilities.js           Basic attacks, abilities and ultimates
    ai.js                  Objective/aggressive/defensive roles and champion-aware decisions
    realm-mechanics.js     Realm hazards and signature mechanics
    match.js               Match state, teams, Relic rules, win/loss and results
  systems/
    progression.js         XP, mastery, achievements, challenges, cosmetics, history and codex
  render/
    renderer.js            Camera, arena rendering, HUD overlays and minimap
    realm-art.js            Procedural realm art and animated terrain
    champion-art.js         Procedural champion art and animations
    fx.js                   Particles, telegraphs, impacts and screen effects
  ui/
    ui.js                   Screens, selection, HUD and results presentation
tests/
  *.test.mjs                Node test suites
  tools/                    Live-site checks, browser flow, screenshots and simulations
docs/
  GAME_DESIGN.md
  TECHNICAL_ARCHITECTURE.md
  CHAMPION_ROSTER.md
.github/workflows/
  render-ci.yml              Automated tests and live Render verification
render.yaml                  Render Static Site Blueprint
```

## Layering and simulation

The data layer feeds the pure game simulation. Rendering and UI read simulation state; `main.js` connects the layers. The simulation does not depend on the DOM or Canvas, allowing combat, AI, realm rules, and match outcomes to be exercised in Node tests.

The game uses a fixed 60 Hz simulation step with an accumulator. Each step processes player and AI intent, movement and abilities, collisions, projectiles, zones, realm mechanics, Relic state, and match-end conditions. Match randomness is driven by a seeded random-number generator, making seeded simulations reproducible.

## Game systems

- **Combat:** health, shields, damage reduction, healing, status effects, cooldowns, projectiles, dashes, pulls, knock-backs, traps, and revival.
- **AI:** objective, aggressive, and defensive roles; champion-specific ability logic; retreating; hazard steering; and telegraph dodging.
- **Realms:** arena geometry and mechanics are data-driven. Symmetry and navigation tests check that both sides have fair access to the objective.
- **Progression:** versioned local storage records profile, XP, levels, champion mastery, achievements, challenges, cosmetics, match history, realm records, and codex discoveries.
- **Input:** keyboard and mouse on desktop; virtual joystick, hold-to-attack, and tap/drag ability controls on touch devices.
- **Rendering:** procedural champion and realm art, particles, ability telegraphs, effects, HUD, and minimap.

## Persistence and privacy

Progress is stored in browser LocalStorage for the current site origin. Save migration and recovery logic protect older or malformed saves; settings include export, import, backup restore, and reset. Without LocalStorage, the game can fall back to in-memory state. There are no player accounts or remote game-state services.

## Hosting and deployment

The public release is hosted on **Render as a Static Site**. The Render Blueprint in `render.yaml` stages only `index.html`, `css/`, `js/`, and `assets/` into `dist/`. Render deploys from `main` after the GitHub Actions test check passes (`autoDeployTrigger: checksPass`). The workflow then verifies the live Render site by crawling the HTML, stylesheets, and reachable JavaScript modules.

The game is not published through GitHub Pages. GitHub remains the public source repository and Render's source integration; Render is the player-facing hosting destination.

## Quality and test strategy

Run:

```bash
npm ci
npm run check
npm test
```

The 137-test suite covers combat, champions, AI, realms, Relic logic, outcomes, progression, save migration/recovery, tutorial flow, static consistency, and simulated UI behaviour. Separate tooling supports AI-vs-AI balance simulations, headless browser flows, screenshots, and a live-site asset crawl.

Simulation and automated tests are evidence about code paths and repeatability; they are not substitutes for human balance testing, physical-device testing, or assistive-technology testing.
