# Technical Architecture

Plain HTML5 + CSS3 + JavaScript ES modules + Canvas 2D. No dependencies, no bundler, no backend. The repository root is
the deployable site.

```
index.html            page shell: canvas, HUD, every screen (hidden/shown by CSS classes)
css/style.css         theme, layouts, touch layout, responsive rules
assets/favicon.svg    only static asset (all art is procedural)
js/
  main.js             Game class: wiring, fixed-timestep loop, navigation, pause, match lifecycle
  core/
    util.js           math, seeded RNG, formatting, colours
    storage.js        versioned LocalStorage wrapper (migrations, backup, in-memory fallback)
    input.js          keyboard / mouse / virtual joystick / ability buttons -> "intent" object
    audio.js          procedural WebAudio effects and ambience
  data/
    champions.js      champion + ability data, future-champion designs
    lore.js           realms, factions, arena text, tips
    progression-data.js  difficulty presets, cosmetics, achievements, challenges, level curves
  game/               (pure simulation: no DOM, runs in Node)
    arena.js          arena definition, collision helpers
    combat.js         units, status effects, damage/heal/shield, dashes, channels, projectiles, zones
    abilities.js      basicAttack/castAbility + per-ability implementations
    ai.js             roles, target selection, steering, retreat, per-champion ability rules
    match.js          Match state machine: teams, countdown, Relic logic, win/lose, results
  systems/
    progression.js    profile, XP/levels, mastery, achievements, challenges, cosmetics, history
  render/
    renderer.js       camera, cached arena art, Relic, zones, projectiles, overlays, minimap
    champion-art.js   procedural champion silhouettes, health bars
    fx.js             particles, rings, slashes, floating numbers, screen shake (event-driven)
  ui/
    ui.js             screens, champion select, codex, profile, results, HUD updater
tests/                node:test suites (+ optional jsdom smoke test)
.github/workflows/pages.yml   test + deploy to GitHub Pages
```

## Layering

```
        main.js (Game)
       /    |     \      \
  input   Match   Renderer  UI / Hud     <- Match has no knowledge of the DOM or canvas
     \      |      |
      intent  events -> FxSystem / audio / announcer
```

* **Simulation** (`game/*`) is deterministic given a seed and a stream of intents, and never touches the DOM. That is
  what makes it testable headless.
* **Intent**: `{ mx, my, face, aim, basic, casts[] }`. The player's input and every AI controller produce the same
  structure; `Match.applyIntent` is the single place that moves units and fires abilities, so both sides obey the same
  cooldown/crowd-control rules.
* **Events**: the simulation emits plain objects (`damage`, `heal`, `death`, `cast`, `hit`, `ring`, `announce`, `end`, …) into
  `match.events`. `main.js` drains them each step and forwards them to `FxSystem`, the audio manager and the HUD
  announcer. Visual/audio effects can therefore never change gameplay.
* **Loop**: `requestAnimationFrame` with a fixed 1/60 s simulation step (max 5 catch-up steps per frame) and a
  variable-rate render.

## Key mechanisms

| Concern | Implementation |
| --- | --- |
| Hit detection | circle overlaps (units, projectiles, zones); melee uses a cone test; dashes test overlap each tick |
| Collision | units are pushed out of pillars/arena edges (`resolveWorld`) and softly separated from each other |
| Status effects | `unit.status[]` of `{type, remaining, value}`; helpers `addStatus/hasStatus/statusValue`; shields in `unit.shields[]` |
| Ground effects | `zones` (delayed bursts, DoT/slow fields, ward fountains, follow-aura) |
| Cooldowns | `unit.cd[slot]` decremented each step; `castAbility` is the only entry point |
| Relic | `Match.updateRelic` counts living champions in the circle per team; contested / attuning / idle states |
| AI | think-every-`react` seconds (target, goal, ability), per-frame steering + attack; same intents as the player |
| Rendering | arena pre-rendered once into an offscreen canvas (1.25×), dynamic layers redrawn each frame |
| Camera | follows the player; shows ~720 world units vertically on every device; clamped to the arena |
| Persistence | `SaveStore` (key `eternalrealm.save`, `version` field, migration table, `.backup` key on corruption) |

## Extending the game

* **New champion:** `champions.js` entry → ability ids in `abilities.js` (`IMPLS`) → rules in `ai.js` (`ABILITY_AI`) →
  drawing in `champion-art.js`. The test-suite checks every ability id has an implementation.
* **New realm/arena:** create another arena object like `ARENA` (bounds, relic, wards, spawns, obstacles) and pass it to
  `Match`/`Renderer`. Realm art would replace `Renderer.buildArenaCache`.
* **New save fields:** add them to `createDefaultSave()`; `SaveStore.mergeDefaults` fills them in for old saves. For
  structural changes bump `SAVE_VERSION` and add `migrations[n]`.

## Browser compatibility & safety notes

* Pointer Events handle mouse, pen and touch uniformly. `touch-action: none`, `user-select: none` and a non-passive
  `touchmove` guard are applied **only while `body.playing`**, so menus/profile/codex scroll normally.
* Viewport meta disables pinch-zoom; the canvas uses `devicePixelRatio` (capped at 2) for sharpness.
* Audio is created lazily on the first user gesture (iOS Safari requirement).
* The page auto-pauses on tab blur / visibility change.
* `env(safe-area-inset-*)` keeps HUD controls clear of notches and the home indicator.
* Errors: isolated exceptions are logged; repeated ones show a readable fatal-error panel. LocalStorage failures fall
  back to in-memory progress and the results screen tells the player.
* No network requests, third-party scripts, fonts or analytics.
