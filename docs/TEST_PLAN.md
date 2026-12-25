# Test Plan

This document separates **what was actually verified** from **what still needs a human on a real device**.
Nothing here claims real iPad Safari / iPhone / Android testing — that has **not** been performed.

## 1. Automated checks (`npm test`, Node ≥ 22.22)

`npm ci && npm test` runs 97 tests (`node --test tests/*.test.mjs`). `npm run check` syntax-checks every file and imports every
headless module. The same commands run in CI on every push (`.github/workflows/pages.yml`).

**Deployment gating:** GitHub Pages is configured as *Deploy from a branch* (`main` / root; `build_type: legacy`), so GitHub publishes every push
to `main` regardless of test results. The CI workflow runs in parallel and verifies the live site afterwards; it does not block publishing.
Only the optional Actions mode (`PAGES_MODE=actions`) makes the deploy job depend on the tests.

| Suite | Tests | What it covers |
| --- | --- | --- |
| `tests/champions.test.mjs` | 12 | Stats of all **seven** champions; every basic attack hits and respects cooldown; every one of the 28 abilities can be cast, starts its cooldown and is blocked while cooling down; Sorrel (burn, pierce, trap arming/rooting/ignoring allies, flame dash, telegraphed salvo); Zephyra (frost → chill, chain lightning with Chilled bonus, Shocked fire bonus, no-target casts refund cooldown, tempest stun); Ilyra (healing basic, heal-over-time, riptide pull, shield wave, **revive** of a fallen ally, healing hymn); Dunmar (Tempered Plate stacks/cap/expiry, slam, grapple, bulwark, leap over a pillar and stun); AI for every champion moves, casts and contributes; every ability slot is used by the AI over long runs; AI Ilyra heals and revives; **corrupt / zero-length / NaN aim never corrupts a match** (every champion and slot) |
| `tests/realms.test.mjs` | 21 | Seven realms with the right names, distinct themes/mechanics/home champions and lore; layouts symmetric; obstacles/hazards clear of spawns, wards and the Relic circle; **flood-fill navigation** from every spawn to the Relic, wards and other spawns (lava treated as impassable); collision; a valid match for every realm × champion; each realm mechanic (Sunburst, mist cloaking, brambles/blooms, lava with no kill credit, lightning telegraph → stun for both teams, swirl and drift currents, vent telegraph → burn + knock-back); kills still never win in any realm; time-out rules; AI-vs-AI matches terminate in every realm; AI reaches the circle in every realm, avoids lava (<3% of the time) and dodges telegraphed lightning; difficulty scaling |
| `tests/game.test.mjs` | 27 | Core combat: hit/miss/cooldown, stun vs. root, damage order (shield → reduction → invulnerable), heal caps, Thorne/Auren/Nyriel ability effects, pillars block projectiles; respawn at ward with invulnerability; dead champions cannot capture; **killing all enemies does not win**; **Relic**: solo capture wins, stacking speeds capture, enemy capture = defeat, contest freezes progress, drain, idle decay, time-out tie-breakers; wards; forfeit; AI roles, retreat, 9 full AI-vs-AI matches |
| `tests/progression.test.mjs` | 12 | Persistence across reloads, corrupt/newer saves, graceful storage failure, level and mastery curves, XP/stats/achievements/cosmetics, streaks, forfeits, equip rules, daily challenges, reset |
| `tests/progression-v2.test.mjs` | 13 | **Save migration v1 → v2** (nothing lost, new fields added), defaults for 7 champions / 7 realms, realm records and codex discovery, mastery for all champions, realm/revive achievements and cosmetics, cosmetics have no stats and do not change the simulation, export/import round trip and rejection of garbage, backup recovery, audio/quality settings persistence, **valid-JSON saves with damaged field types are repaired** (14 shapes) while good data and the daily-challenge key are kept |
| `tests/tutorial.test.mjs` | 2 | Seven tutorial steps are complete; the tracker advances in order against a real headless match |
| `tests/static.test.mjs` | 9 | Every relative import resolves; `index.html` references only existing relative files; no external network resources; every `el('id')` exists; every `data-action` has a handler; docs and workflow exist; zoom/scroll lock rules; **responsive CSS** breakpoints, touch layout, safe areas and touch-target sizes; no placeholder/“locked”/TODO content |
| `tests/dom.test.mjs` | 1 | **Simulated browser (jsdom, canvas stubbed)** loading the real `index.html` + `js/main.js`: title → realm select (7 cards) → champion select (7 champions, none locked) → realm intro → match; HUD, keyboard, mouse-through-touch-layer, touch joystick/buttons, pause, Relic victory, verdict, results, version-2 save with realm record, codex tabs (realm chronicles unlock after a visit), settings sliders/quality/shake, save export/import/reset, forfeit and play-again, tutorial from first step to completion; no console errors |

## 2. Rendering check (tool, not part of `npm test`)

`npm i --no-save @napi-rs/canvas && npm run screenshots` runs the **real renderer** on a real 2D canvas implementation
(1280×720, 1024×768, 844×390) for every realm, including previews, minimaps and a sheet of every effect style, and writes
PNGs. It confirmed the drawing code runs without Canvas API errors and that the seven realms and seven champions are visually distinct
and legible (inspected by eye). These are **not** screenshots from a real browser and none are committed.

## 3. Live-site check (`npm run verify-live`)

`node tests/tools/verify-live.mjs <url>` fetches `index.html` from the deployed site, then every stylesheet, icon and ES module
reachable through the import graph, and checks HTTP status and JavaScript MIME types. CI runs it after each push to `main`.
It proves the files are served; it does **not** execute the game in a browser.

## 3b. Release audit findings (fixed)

- Saves that were valid JSON but had wrongly typed fields (e.g. `profile` as text, `history` as a string, `mastery.auren` null) loaded and then threw
  when a match was recorded. `SaveStore.mergeDefaults` now repairs wrong types and negative / non-finite numbers.
- A NaN or zero-length aim value could spread NaN through the simulation; `castAbility`, `basicAttack` and `aimDir` now fall back to the facing direction.
- The live site could not be fetched from the audit sandbox (TLS error), so live verification relies on the CI `verify-live` job and the GitHub Pages API
  (`status: built`, built commit equal to `main`).

## 4. Not tested (needs a human)

- Real iPad Safari / iPhone / Android Chrome / desktop Chrome, Firefox, Safari: touch feel, performance, audio, notch and
  orientation behaviour, `100vh` quirks, WebAudio unlock timing.
- Frame rate on low-end devices (a Low-effects setting exists but has not been measured on hardware).
- Human-played balance: win rates in `docs/CHAMPION_ROSTER.md` come from AI-vs-AI simulation.
- Accessibility with screen readers and colour-blind players.

## 5. Manual checklist for a real device

1. Open the live URL, no console errors; add to Home Screen (iPad/iPhone).
2. Tutorial: complete all seven steps with touch controls.
3. Play one match in each realm; verify the hazard warnings are readable on a phone.
4. Rotate during a match; pause; resume; background and return (auto-pause).
5. Use Settings: volume sliders, Low effects, export and import the save.
6. Reload; confirm profile, mastery, achievements and cosmetics persisted.
