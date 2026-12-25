# Test Plan

This document separates **what was actually verified** from **what still needs a human on a real device**. Nothing here
claims real iPad Safari / iPhone / Android testing — that has **not** been performed.

## 1. Automated checks (run with `npm test`)

Run with Node ≥ 20 (`node --test tests/`). 47 tests at the time of writing.

| Suite | What it covers |
| --- | --- |
| `tests/game.test.mjs` (27) | Champion data integrity (3 playable, 4 future not selectable, every ability implemented); basic attack hit/miss/cooldown; ability cooldown set/tick/block; stun vs. root semantics; damage order (shield → DR → invulnerable); heal cap and credit; every Thorne / Auren / Nyriel ability effect; pillar blocking projectiles; death → respawn at ward with invulnerability; dead champions cannot capture; **killing all enemies does not win**; **Relic**: solo capture wins, stacking speeds capture, enemy capture = defeat, contested freezes progress, drain, idle decay, time-out tie-breakers; ward heal/burn; forfeit; AI moves/fights/casts, objective AI enters the circle, aggressive AI hunts the player, hurt AI retreats; 9 full AI-vs-AI matches (3 champions × 3 difficulties) terminate with a valid result |
| `tests/progression.test.mjs` (12) | Save persists across "reloads"; corrupt save backed up; newer-version save not clobbered; migration hook + default merging; failing storage degrades gracefully; level/mastery curves; XP, stats, mastery, history, achievements and cosmetic unlocks; streaks and forfeits; equip rules; history cap; cosmetics carry no stat fields; deterministic daily challenges and refresh; reset |
| `tests/static.test.mjs` (7) | Every relative import resolves (with `.js`); `index.html` references only existing relative files (GitHub Pages friendly); no external network resources; every `el('id')` exists in the HTML; every `data-action` has a handler; docs + workflow files exist; zoom/scroll lock rules present |
| `tests/dom.test.mjs` (1, needs jsdom) | **Simulated browser**: loads the real `index.html` and `js/main.js` in jsdom with a stubbed canvas, then clicks title → champion select (locked champions not selectable) → intro → match; verifies countdown, HUD, keyboard movement + ability cast, cooldown text, touch joystick + touch ability + attack button, pause freezes the simulation, a Relic victory without kills, verdict banner, results screen, LocalStorage persistence, profile/codex/how-to render, sound toggle, forfeit and play-again, and that no console errors occur |

`dom.test.mjs` is skipped automatically if jsdom is not installed (`npm i --no-save jsdom`).

## 2. Rendering check (tool, not part of `npm test`)

`node tests/tools/render-screenshots.mjs` (needs `npm i --no-save @napi-rs/canvas`) runs the **real renderer** on a real
2D canvas implementation for 1280×720, 1024×768 and 844×390 viewports, including mid-fight frames with ultimates, and writes PNGs.
It confirmed the drawing code runs without Canvas API errors and the arena/Relic/champions/zones/health bars are legible at
phone size. These are *not* screenshots from a real browser and none are committed to the repo.

## 3. Source-code inspection

Reviewed by reading: pointer-event handling (touch joystick, drag-to-aim buttons, pointer capture guarded by try/catch),
`touch-action` / `user-select` rules scoped to `body.playing`, safe-area insets, audio unlock on first gesture,
auto-pause on blur/visibility change, error fallbacks, and that no module outside `game/` is imported by the simulation.

## 4. Manual test checklist (NOT yet performed on real devices)

Please run on real hardware before calling the release device-verified:

- [ ] iPad Safari (landscape + portrait): load from the Pages URL, play a full match with touch controls.
- [ ] iPhone Safari / Android Chrome: joystick comfort, button sizes, no accidental scroll/zoom/long-press selection, notch/home-indicator clearance.
- [ ] Desktop Chrome, Firefox and Safari: keyboard + mouse aiming, resize window mid-match, tab switch auto-pause.
- [ ] Audio starts after the first tap on iOS; mute persists.
- [ ] LocalStorage persistence across reloads (and behaviour in Private Browsing).
- [ ] Frame rate on an older iPad (reduce `MAX_PARTICLES` in `render/fx.js` or set `renderer.lowQuality` if needed).
- [ ] Balance feel across the three difficulties with human players (all balance so far comes from AI-vs-AI simulation).

## 5. Release gate (acceptance criteria → evidence)

| Criterion | Evidence |
| --- | --- |
| Source code in repo | this repository |
| Title screen works | dom test |
| ≥ 3 playable champions | game test + dom test |
| Champion selection works | dom test |
| Arena loads and renders | screenshot tool (real canvas) + dom test (stub) |
| Movement and combat | game + dom tests |
| Abilities and cooldowns | game tests, dom test (HUD cooldown text) |
| Meaningful AI | game tests |
| Relic capture/defense genuinely works | game tests (capture, contest, drain, decay, no kill-win) |
| Victory / defeat | game tests + dom test (win via Relic, forfeit defeat) |
| Results displayed | dom test |
| Progression persists | progression tests + dom test |
| Mobile + desktop layouts | CSS media queries and touch layout inspected; **real-device test pending** |
| Documentation | README + `docs/` |
| Pages deployment configured | `.github/workflows/pages.yml` |
| Live URL verified | see README / final report |
