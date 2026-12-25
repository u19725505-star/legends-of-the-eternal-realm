---
sessionId: session-261225-133115-i84h
---

# Audit Findings

### Overview & honesty statement
This is a **gameplay completion audit**, not a release declaration. The project is **not declared finished or release-ready**. Evidence comes from three sources only:
- **Source reading** of `js/game/*`, `js/data/*`, `js/render/*`, `js/ui/ui.js` and `js/main.js` (not every file was read line by line).
- **A headless AI-vs-AI batch this session** (scratch script outside the repo): 7 realms x 7 champions x 2 seeds = 98 matches, `warrior` difficulty, the player slot driven by the AI (`autopilot`).
- **Existing automated tests** (106 pass): simulation and jsdom with a stubbed canvas. These are NOT real-browser, real-device or human play.

**No human has played this game and no real browser or device has run it.** Anything about feel, fun, readability, performance and audio quality is **Not verified**.

Status legend: **C** = Complete and playable (by code and headless simulation) | **I** = Implemented but incomplete | **P** = Partially functional | **S** = Placeholder or simulated | **M** = Missing | **NV** = Not verified.

### Headline numbers from the 98-match simulation
- **Only 38 of 98 matches ended by Relic capture. 58 ended on the 6:00 timer** and 2 on timer plus kills tie-break. In practice the match is usually decided by timeout, so "capture to 100%" is rarely the real finish.
- Average match length was 269-332 s, so nearly the whole 360 s limit is used. Stormcrown had the fewest captures (4 of 14).
- **Player-side win rate by champion (14 matches each, small sample):** Auren 100%, Thorne 86%, Dunmar 86%, Ilyra 71%, Zephyra 57%, Nyriel 50%, Sorrel 50%. Auren is dominant; the assassin and the marksman are weak when AI-driven.
- **By realm (14 matches each):** Dawnspire 57%, Ironhold 64%, Moonveil and Cinderfall 71%, Verdant, Stormcrown and Stillwater 79%.
- **Stability:** no NaN or non-finite unit state in any of the 98 matches.
- **Caveat:** the player was AI-driven, so this measures AI-team balance and not human balance.

### System classification (player journey)
| System | Status | Evidence and gaps |
|---|---|---|
| Main menu / title | C (code) / NV (visual feel) | Screens in `index.html` and `js/ui/ui.js`; navigation covered by `tests/dom.test.mjs` and `tests/accessibility.test.mjs`. |
| Tutorial | I / NV | `js/data/tutorial.js` (86 lines), `tests/tutorial.test.mjs` (2 tests). The user reports it as done, but whether it teaches the real objective flow to a new human is unverified. |
| Realm selection | C (code) | `drawRealmPreview` thumbnails, `aria-pressed` and a realm intro with lore. Visual quality NV in a real browser. |
| Champion selection | C (code) | All 7 selectable; no locked cards remain (checked by grep: no "Awakening Soon" text). |
| Match init | C | `Match` constructor takes the realm, a 3v3 team set-up, wards and `initRealm`. Countdown is 3.5 s. |
| Controls (desktop, touch) | I / NV | Implemented in `js/core/input.js`. Touch feel, the ability-button layout, auto-aim and phone-sized readability are NV. Champions look small on phones (noted in earlier session). |
| Combat and abilities | C (sim) | 28 abilities + 7 basics castable, cooldown-gated and tested in `tests/champions.test.mjs`. Hit-feel, effect clarity and sound are NV. |
| AI allies / enemies | I | `js/game/ai.js`: 3 roles, target selection with focus fire, retreat to ward, per-champion `ABILITY_AI` for all 7, telegraph dodging (not on `initiate`), lava avoidance. Gaps below. |
| Astral Relic | I (rules C, pacing weak) | `Match.updateRelic`: capture, contest, drain and idle decay all work and are tested. But 58% of matches time out (see numbers above). |
| Victory / defeat | C | `checkEnd`/`end`: capture 100%, timeout by attunement, then kills, then damage tie-break. Verdict and results screens are tested in jsdom. |
| Results | C (code) | `buildResult` stats and rewards. Presentation NV. |
| Progression | C (code) / I (content depth) | `js/systems/progression.js`, `js/core/storage.js`: XP, levels, mastery, 17 achievements, 10 daily challenges, history, save repair. Cosmetics are tints, trails and titles only (little visible variety). |
| Replay / return to menu | C (jsdom) | Play-again, forfeit, restart-from-pause covered by tests. |
| Audio | S-ish / NV | `js/core/audio.js` is a procedural WebAudio synth with a `SOUNDS` table and per-realm ambience. Per-champion ability sounds were not audited and real audio is unheard. |
| Team coordination | M / P | Allies use fixed roles (objective, defensive). The player cannot ping or command. Allies do react to a hurt ally only if they are Support (Ilyra). |

### Champions (all 7 have kit, art and ability AI; none human-tested)
- **Auren (Guardian):** C by code. Dominant in simulation (100%). Tune down or make counterable.
- **Nyriel (Assassin):** C by code. 50%. AI-driven blink or burst use is probably weak; unverified.
- **Thorne (Warden):** C by code. 86%.
- **Sorrel (Ranged):** C by code. 50%. Projectile, trap and salvo effects were checked only in node-canvas screenshots.
- **Zephyra (Mage):** C by code. 57%. Combo statuses (chill, shock, burn) are implemented; whether the player can read them is NV.
- **Ilyra (Support):** C by code. 71%. `Support` AI follow-heal logic exists.
- **Dunmar (Frontline):** C by code. 86%. Tempered-plate stacks are drawn and tested.
- Distinct identity is clear on paper and in the 1x/2x contact sheets (silhouette and colour). Animations were checked only as still frames. **Whether each feels distinct to play is NV.**

### Realms (all 7 playable in simulation, each with data-driven mechanic and art)
- **Dawnspire:** Sunburst every 40 s (first at 30 s). C. The AI deliberately ignores sunburst. Lowest AI win rate (57%).
- **Moonveil:** mist stealth. C by code; AI target visibility respects stealth (`isVisible`). Whether stealth is readable and fun is NV.
- **Verdant:** brambles slow, blooms heal. C. The AI does not route around brambles.
- **Cinderfall:** lava damage. C. The AI routes around lava and leaves lava.
- **Stormcrown:** random lightning strikes with telegraph. C. Fewest Relic captures; storms plus stun may stall objective progress.
- **Stillwater:** currents push units. C by code. AI steering ignores currents; NV for pushing the player through obstacles.
- **Ironhold:** four vents, 9 s rhythm. C.
- Visual distinctness was checked only in Node-canvas screenshots at three sizes, not in a browser. Realm identity beyond art (layouts, sightlines, objective position) is mostly symmetric variants of the same Relic-in-the-centre set-up; gameplay distinction is the single hazard type.

### Can a human player (per the audit brief)?
- Start a match: yes (jsdom-verified flow).
- Control a champion: **implemented; feel NV**.
- Fight opponents: yes in simulation.
- Cooperate with AI allies: **partly** (allies run roles but cannot be commanded).
- Capture and defend the Relic: yes by rules, but matches mostly end by timer.
- Win or lose: yes (all end conditions tested).
- Receive results and progression: yes (tested).
- Start another match: yes (tested).
- **Whether it is fun, fair and readable on a real device: NV. This cannot be claimed.**

# Prioritized Roadmap

Each item gives: status | files | what is missing | recommended implementation | tests. No new major features; items are tuning, completion and verification of what exists.

### A. Essential gameplay functionality
**A1. Relic matches rarely resolve by capture (P).**
- Files: `js/game/match.js` (`MATCH_CONFIG`: `baseCaptureRate 2.2`, `stackBonus 0.45`, `drainFactor 1.2`, `idleDecay 0.6`, `timeLimit 360`; `updateRelic`, `checkEnd`), `js/game/ai.js` (`think`, `engageGoal`).
- Missing: pacing that lets the objective, not the timer, end most matches. 58% of 98 sim matches timed out.
- Recommendation: tune config first (higher base capture rate or ramp by time, lower idle decay), and check that AI teams do not both stand in the circle forever. Only if tuning is insufficient, add a light overtime that raises capture speed after a set time (a rule tweak, not a new mode). Keep the "kills never win outright" rule.
- Tests: a repeatable balance harness (see G1) asserting capture-ending share within a target band; keep existing Relic tests (`tests/game.test.mjs`); add a test for any new overtime rule.

**A2. Real-device playability (NV).**
- Files: `js/core/input.js`, `css/style.css`, `js/ui/ui.js` (`HUD`).
- Missing: any human play of touch joystick, ability buttons, auto-aim, readability of small champions on phones.
- Recommendation: run the manual checklist in `docs/TEST_PLAN.md` on iPad Safari, iPhone, Android and desktop; record results honestly. Then fix confirmed issues (e.g. unit scale on phones via camera zoom in `Renderer.updateCamera`).
- Tests: only manual; add unit tests for any changed input maths.

**A3. Difficulty settings (I).**
- Files: `js/data/progression-data.js` (`DIFFICULTIES`), `ai.js`.
- Missing: verification that Initiate is clearly easier and Legend clearly harder for a human; `initiate` disables telegraph dodging.
- Recommendation: run the harness per difficulty and a human check.
- Tests: harness asserting monotonic AI strength across difficulties.

### B. Champion completion
**B1. Balance skew (I).** Auren 100% vs Nyriel and Sorrel 50% in simulation. Files: `js/data/champions.js`, `js/game/abilities.js`, `ABILITY_AI` in `ai.js`. Recommendation: widen the sample (more seeds, enemy and ally compositions, fixed champions per side), then tune numbers; improve Nyriel and Sorrel AI ability logic before nerfing Auren. Tests: harness win-rate band (e.g. every champion between 35% and 65% over a large sample), plus existing `tests/champions.test.mjs`.

**B2. Distinct identity in play (NV).** Files: `champion-art.js`, `fx.js`, `abilities.js`. Missing: human confirmation that each kit reads clearly; per-ability cast, hit and cooldown feedback. Recommendation: play each champion in a real browser and list any ability with weak or missing feedback; fix per ability. Tests: extend the existing per-ability tests to assert each ability emits a feedback event or zone.

**B3. Champion AI quality (I).** `ABILITY_AI` exists for all 7. Recommendation: log casts per champion per match in the harness to catch abilities the AI never uses; fix. Tests: each champion's AI casts every slot at least once over N matches.

### C. Realm completion
**C1. Hazard awareness in AI (P).** Files: `js/game/ai.js` (avoidance near line 400-480), `realm-mechanics.js`. Lava and telegraphs handled; brambles, currents and Initiate-level dodging are not. Recommendation: soft-avoid bramble when a clear path exists; account for current drift in steering. Tests: AI path tests per terrain type on `tests/realms.test.mjs` fixtures.

**C2. Gameplay distinction beyond one hazard (I).** Files: `js/data/realms.js`. Layouts are symmetric variations with one mechanic each. Recommendation: do not add features; verify each mechanic measurably changes play (harness metrics: where fights happen, time in circle) and tune obstacle layout where realms play the same. Tests: harness metrics differ across realms (e.g. mean fight distance from Relic).

**C3. Realm balance (I).** Dawnspire 57% to 79% on others, Stormcrown rarely captured. Tune storm interval or stun; sunburst timing. Tests: harness bands per realm.

**C4. Visual verification in a real browser (NV).** Files: `js/render/realm-art.js` (1779 lines), `renderer.js`. Only Node-canvas checked. Recommendation: capture real screenshots per realm at phone, iPad and desktop sizes; check frame rate on a tablet; lower particle counts if needed (the Auto/Low effects setting exists).

### D. Match mechanics and AI
**D1. Team coordination (P/M).** The brief asks for "respawning and team coordination". Allies have fixed roles; no player input. Recommendation: within the existing architecture, make allies react to the player's position and to Relic state (e.g. defensive ally retakes the circle when the player captures); a ping or command wheel would be a new feature and stays out until A1-D3 are done. Tests: ally follows capture state in `tests/game.test.mjs`.

**D2. Respawn and end-of-match transitions (C).** Tested. Keep.

**D3. Stalemate behaviour (P).** Both teams contesting leaves progress frozen. Recommendation: AI sets that kill-or-clear the circle (focus on circle intruders is already scored); check target stickiness and retreat thresholds with harness timelines. Tests: no match with a frozen Relic for more than N seconds in the harness.

### E. Graphics, animations and sound
**E1. Combat feedback (NV).** `fx.js`, `renderer.js`. Check damage numbers, hit flashes, status pips, cooldown clarity in a browser. Enemy status pips are colour-coded only (known).
**E2. Audio (NV).** `js/core/audio.js` `SOUNDS` table. Audit that every ability, hit, win and lose event has a sound and that levels are balanced; test on iOS. Tests: a static test that every emitted event name used by the game maps to a sound or is intentionally silent.
**E3. Champion animations (NV).** Only still frames reviewed; verify in motion.

### F. Progression and replayability
**F1. Reward pacing (NV).** `progression.js`, `progression-data.js`. Check XP curve against the realistic number of matches per level and that achievements and challenges are earnable. Tests: simulated progression of N matches in `tests/progression-v2.test.mjs` style.
**F2. Cosmetics depth (I).** Only tints, trails and titles; limited visible variety. Recommendation: verify each cosmetic renders and has no combat effect (existing test); do not add new cosmetic systems yet.
**F3. Save robustness (C).** Repair and migration tested.

### G. Final testing and release
**G1. Balance and pacing harness (M).** Convert the scratch simulation into `tests/tools/balance-sim.mjs` (not part of `npm test`) that prints capture vs timeout share, win rate per champion, per realm and per difficulty, and cast counts. Add a fast, deterministic subset to the test suite with loose bands.
**G2. Real browser and device checks (NV).** Run a headless real browser (Playwright, if it can be installed) for load and console errors; then a human tester on iPad Safari, iPhone and Android. Record results in `docs/TEST_PLAN.md` clearly separating automated and manual.
**G3. Deployment truth (C).** Pages is deploy-from-branch; tests do not gate publishing. Keep README accurate.
**G4. Documentation.** Update README, `docs/TEST_PLAN.md`, `docs/GAME_DESIGN.md` with a status table matching this audit. Do not add a release-ready declaration.

# Testing

### Validation approach
- Every fix is accompanied by a regression test where practical; existing 106 tests must keep passing (`npm run check`, `npm test`).
- Balance and pacing changes are validated with the headless harness (`tests/tools/balance-sim.mjs`) over a larger sample than this audit used (many seeds, shuffled ally and enemy champions, all three difficulties). Report numbers with the sample size.
- A small deterministic subset enters `npm test` with loose bands so the suite stays fast.

### Key scenarios
- Share of matches ending by Relic capture within the agreed target band across all 7 realms.
- No champion's win rate outside the agreed band; every champion's AI casts all four ability slots.
- No match with a frozen Relic for more than N seconds.
- AI routes around lava and brambles and accounts for currents; storms, vents and sunburst telegraphs still behave as before.
- Difficulty ordering is monotonic.

### Edge cases
- No NaN or non-finite state after tuning (existing stress approach).
- Save compatibility unchanged.

### Explicitly not verifiable by an agent
Real iPad Safari, iPhone, Android and desktop-browser play; touch feel; frame rate; real audio; screen readers; colour-blind use; human balance and fun. These stay listed as human tests.

# Delivery Steps

###   Step 1: Deliver the audit and build a balance/pacing harness
The audit findings are written up and the numbers behind them can be reproduced with a committed tool.

- Turn the scratch 98-match simulation into `tests/tools/balance-sim.mjs` (outside `npm test`): capture vs timeout share, win rate per champion, realm and difficulty, ability cast counts, longest frozen-Relic stretch.
- Run it on a larger sample (more seeds, shuffled compositions, three difficulties) and record the results.
- Add a status table (Complete / Incomplete / Partial / Placeholder / Missing / Not verified) to `docs/GAME_DESIGN.md` and `docs/TEST_PLAN.md`; make no release-ready claim.

###   Step 2: Fix Relic pacing and stalemates (Roadmap A1, D3)
Most simulated matches end by Relic capture instead of the 6:00 timer, without kills becoming the win condition.

- Tune `MATCH_CONFIG` in `js/game/match.js` (capture rate, stack bonus, drain, decay) using the harness.
- Only if tuning is not enough, add a small overtime rate increase after a set time.
- Adjust AI circle behaviour in `js/game/ai.js` so contested stalemates resolve.
- Add tests: capture-share band, no long frozen Relic, existing Relic tests still pass.

###   Step 3: Balance champions and complete champion AI (B1-B3)
Every champion's win rate sits in an agreed band and the AI uses all four of its abilities.

- Improve Nyriel and Sorrel `ABILITY_AI` before nerfing Auren; then tune numbers in `js/data/champions.js` and `js/game/abilities.js`.
- Add harness-based tests that each champion's AI casts every slot.
- Check ability feedback events in `js/render/fx.js` and add any missing cues.
- Keep `tests/champions.test.mjs` green.

###   Step 4: Complete realm distinction and hazard-aware AI (C1-C3)
Each realm measurably plays differently and the AI handles its hazards.

- Add AI steering for brambles and currents in `js/game/ai.js` and consider Initiate-level hazard behaviour.
- Tune Stormcrown, Dawnspire and other outliers in `js/data/realms.js` and `realm-mechanics.js`.
- Add per-realm harness metrics and tests, including AI pathing per terrain type in `tests/realms.test.mjs`.

###   Step 5: Team behaviour, feedback, audio and progression checks (D1, E1-E3, F1-F2)
Allies respond to the match state, every game event has feedback, and rewards are paced sensibly.

- Make ally roles react to the player and Relic state without adding a new command system.
- Audit `js/core/audio.js` `SOUNDS` against emitted events; add a static test mapping events to sounds.
- Simulate N matches of progression to check XP pacing, achievement and challenge reachability.

###   Step 6: Real-browser verification, docs and honest release status (A2, C4, G2-G4)
Verification results are recorded accurately and the docs match the audit.

- Attempt a headless real-browser run (load, console errors, screenshots per realm) if a browser can be installed; otherwise state it was not possible.
- Prepare a concise manual device checklist for a human on iPad Safari, iPhone, Android and desktop.
- Run `npm run check` and the full suite, update README, test plan and architecture docs, commit and push, and verify the Pages build.
- Report remaining human-testing needs; make no release-ready declaration.