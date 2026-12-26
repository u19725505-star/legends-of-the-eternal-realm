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

# Step 3 Audit and Experiment Plan

Scope: **audit and experiment plan only.** No champion stat, ability, cooldown, damage, health or AI change, no change to Relic pacing (`MATCH_CONFIG`, accepted Step 2 value `baseCaptureRate: 3.4`), tutorial, progression or match duration. Nothing is committed or pushed. The Step 2 reports in `docs/reports/balance/` and `docs/reports/step2-relic-pacing.md` stay untouched (the new work only adds files). Evidence is AI-vs-AI simulation only; no human, real browser or device is involved.

### 1. Champion role and ability inventory
Source: `js/data/champions.js` (stats, basics, ability descriptions), `js/game/abilities.js` (behaviour per ability id), `ABILITY_AI` in `js/game/ai.js`. Basic DPS = damage / cooldown. Numeric ability values (damage, shield, heal, durations) will be extracted into the report from `abilities.js`; they are not restated here.

| Champion | Intended role | HP | Speed | Radius | Basic (DPS) | a1 / a2 / a3 / ult (cooldown s) |
|---|---|---|---|---|---|---|
| Auren | Guardian: shields, stun, holds the Relic | 1000 | 205 | 21 | melee 46 / 0.68 s (68) | Aegis shield (11) / Shield Bash stun (8) / Sunbrand Pulse knockback+slow (9) / Daybreak Bastion (55) |
| Nyriel | Assassin: blink, burst | 860 | 265 | 17 | melee 41 / 0.42 s (98) | Crescent Throw pierce+slow (4.5) / Lunar Step blink +60% next basic (7) / Veil stealth+speed (12) / Eclipse Barrage teleport 6 strikes (55) |
| Thorne | Warden: control, healing | 940 | 220 | 20 | ranged 33 / 0.74 s (45) | Entangling Roots (9) / Verdant Mending heal+HoT (12) / Briarfield slow+DoT (11) / Heart of the Grove (65) |
| Sorrel | Ranged damage | 790 | 220 | 18 | ranged 40 / 0.6 s (67) + burn 2 s x 9 dps | Piercing Cinderbolt (6) / Smouldering Snare trap (9) / Flare Dash (8) / Pyre Salvo (55) |
| Zephyra | Elemental mage: status combos | 760 | 210 | 18 | ranged 34 / 0.7 s (49) | Rime Lattice chill (8) / Chain Lightning shock (7) / Cinder Burst burn (9) / Tempest Crown (65) |
| Ilyra | Support: heal, shield, revive | 820 | 215 | 18 | ranged 28 / 0.8 s (35), heals allies for 26 | Lifetide Verse (8) / Riptide Pull (10) / Shield Wave (12) / Choir of the Deep incl. revive (70) |
| Dunmar | Heavy frontline: tempered-plate stacks | 1180 | 190 | 25 | melee 58 / 0.95 s (61) | Anvil Slam (9) / Grapple Chain (10) / Forgeheart Bulwark (12) / Anvil Descent (60) |

Static observations (not conclusions): Dunmar has the most HP (1180) and Zephyra the least (760); Nyriel has the highest basic DPS (98) and speed; Ilyra the lowest basic DPS (35). Whether an assassin's burst or a support's heal and shield output converts into Relic wins depends on circle presence, which is not the same as raw output.

### 2. Existing metrics and missing instrumentation
**Already recorded** (`tests/tools/balance-sim.mjs`, `unit.stats` in `js/game/combat.js`): ending reason, winner, duration, Relic state times and longest contested/frozen/no-gain/idle stretches, per-unit cast counts per slot (from `cast`/`basic` events), kills, deaths, assists, damage dealt, damage taken, healing, `captureSeconds`, `contestSeconds`, ultimates cast, non-finite state checks.

**Not recorded, needed to separate usage from effectiveness:**
| Gap | Why it matters | How (default: harness only, no game change) |
|---|---|---|
| Damage per ability slot | Cast count is not effect. The `damage` event has only `kind` (`hit`, `basic`, `ability`) and `src`. | Attribute by tracking each unit's last cast slot and in-flight projectile/zone origin; this is approximate for zones and projectiles. An exact version needs an optional `ability` tag on `dealDamage` opts: **non-behavioural, but a game-file edit, so it needs explicit approval.** |
| Hit rate / hits per cast | A fired skillshot that misses still counts as a cast. | Count `damage` events per cast window; projectile `hit` vs `projectileEnd` events. |
| Crowd-control applied (seconds, targets) | Auren stun, Thorne roots, Zephyra chill/shock, Ilyra pull are the champions' main contribution. | Diff statuses on enemies each tick (type, duration) and credit by status source if available; otherwise by nearest caster. |
| Shield absorbed, effective healing vs overheal | `stats.healing` counts only gained HP; absorbed damage is in the `damage` event (`absorbed`) but not credited to the shield giver. | Use `shield` and `damage.absorbed` events and the shield source field. |
| Time in circle, circle share, time alive, first-death time | Shows whether a champion wins by Relic presence or by tankiness; `captureSeconds` exists but is not reported per champion. | Report existing `captureSeconds`/`contestSeconds` per champion; sample alive-time from unit state every tick. |
| Cooldown utilisation | Casts / (alive time / cooldown) is a usage measure that is independent of effect. | Derived from casts and alive time. |
| Relic contribution | Meter progress gained/denied while a champion is in the circle. | Sample the Relic meters while the champion stands inside. |
| Role and slot in the output | Champion results must be reported per AI role (objective / aggressive / defensive) and per slot. | Already in the match description; add to records. |
| Pairwise and composition effects | Which champions win against which, and with which teammates. | Record both compositions per match (already in the description) and analyse offline. |

**Refactor needed:** `balance-sim.mjs` runs `main()` at import and exports nothing. The new tool needs its setup code (composition draw, paired sides, role and spawn application). Plan: add exports plus a `process.argv[1]` main guard, then run the Step 2 command and confirm the digest is unchanged (`cb624939`; `8c3cf954` with `--config baseCaptureRate=2.2`).

### 3. Current balance observations (Warrior only, Step 2 final run, paired design)
Sample: 105 pairs (210 matches) at Warrior, 160 to 194 appearances per champion, 95% interval about ±7 pp. Realm cells are 30 matches (about ±17 pp). Data: `docs/reports/balance/step1.5-balanced-630.txt`, `step2-final-630.txt`.

| Champion | Step 1.5 (rate 2.2), vs side baseline | Step 2 (rate 3.4), vs side baseline |
|---|---|---|
| Dunmar | +14 pp | +16 pp |
| Auren | +12 pp | +12 pp |
| Thorne | +3 pp | +5 pp |
| Sorrel | -2 pp | -5 pp |
| Zephyra | -6 pp | -5 pp |
| Ilyra | -8 pp | -13 pp |
| Nyriel | -14 pp | -12 pp |

Reading: Dunmar and Auren above, Nyriel and Ilyra below, with intervals of about ±7 pp that exclude zero only for those four (marginally for Ilyra's Step 1.5 value). Thorne, Sorrel and Zephyra are not distinguishable from neutral. **The two columns use the same 630 seeds, so agreement between them is not independent confirmation.** Step 2 raised capture speed, which may favour champions that hold the circle. Cast coverage: every slot is cast in at least 94% of appearances, so "the AI never uses it" is not supported; this says nothing about effectiveness.

The earlier "Auren 100%" figure came from 14 matches and is superseded.

### 4. Why a gap may not be champion strength (confounders to separate)
1. **Role assignment.** Roles (objective, aggressive, defensive) are shuffled per pair and applied by slot, so a champion's results mix with the role the AI gives it. A melee tank on the objective role may do better than a ranged mage in the same role purely from AI behaviour (`RETREAT_HP`, `AGGRO_RANGE` per role in `ai.js`).
2. **Team composition.** Each team has 3 distinct champions. Raw champion win rates include teammates and opponents; Ilyra and Thorne's value depends on who they heal. Duplicates across teams are possible but not within a team, unlike the real game.
3. **The "player" flag.** Slot 0 on both teams is flagged as the player (extra target score, hunted by aggressive AI), so a champion in slot 0 gets focused. This is mirrored on both sides but may hit squishy champions harder.
4. **Realm mechanics.** Lava, mist, currents, vents and storms favour some kits (mobility, ranged, tankiness). Realm cells are too small to tell.
5. **AI quality per champion.** `ABILITY_AI` is hand-written per champion; a weak Nyriel could be a weak script, not a weak kit. A human would use blink and veil differently from the script. Auren's and Dunmar's kits are simpler to script well.
6. **Relic pacing interaction.** Capture rates reward standing in the circle; the champion's own damage matters less.
7. **Difficulty scaling.** Only team 1 is scaled, so Initiate and Legend are not usable for champion fairness; Warrior is the measurement bed. Legend is a sanity check only.
8. **Statistical noise.** At ±7 pp most gaps below about 10 pp are not established.

### 5. Proposed controlled experiments
All use the existing paired design (each pair plays both compositions on both sides, same roles and spawn slots per slot index, per-slot random streams), Warrior difficulty, base seed 1000 (and a second base seed for replication), full 6:00 clock. A 630-match run takes about 41 s, so large samples are cheap.

- **E0, instrumentation validation.** Run the refactored harness with the new recorders on the Step 2 sample. Pass: digest `cb624939` unchanged; new totals reconcile (sum of per-slot damage equals `stats.damage` within tolerance; shield credit plus absorbed matches). Deterministic rerun with `--verify`.
- **E1, large baseline.** Warrior only, about 600 pairs (1,200 matches) per base seed, 2 base seeds. This gives about 1,000 appearances per champion per run and about ±3 pp. Pre-register an agreed band (proposal: adjusted win rate between 45% and 55%) and report every champion with its interval.
- **E2, role stratification.** Report champion x role (objective / aggressive / defensive), and run a forced-role variant (all slots on the same role, then one run per role) to see how much of each champion's result is role-driven. Does not change AI code; roles are assigned by the harness as now.
- **E3, counterfactual swap (strongest causal test).** For each base match (composition, roles, spawns, seed fixed), replace the champion in one slot with each of the 7 champions in turn, on both sides. The difference in win rate between champions in the same slot of the same match isolates the champion effect from composition, role and map. The duplicate rule needs a decision: allow it for the swap only, flagged in the report.
- **E4, composition adjustment.** Offline logistic regression on E1 records: win ~ champion presence on team 0 minus presence on team 1 (+ realm, role). Gives adjusted champion coefficients and pairwise synergies without new simulation.
- **E5, realm x champion.** Use E1 counts stratified by realm (about 85 pairs per realm after E1) and flag only interactions larger than the interval.
- **E6, effectiveness profile.** From E0 instrumentation on E1 data: per champion damage per cast and per slot, hit rate, CC seconds applied, shield absorbed and effective healing per cast, time in circle and circle share, alive time, deaths per minute, cooldown utilisation. Pair each ability's usage (casts) with its effect to show where heavy use is not useful (for example an ability cast often with low hit rate or low effective output).
- **E7, side-effect check for the slot-0 "player" flag.** One variant without the flag on both sides. Does not change gameplay code if the harness can clear the flag; if it cannot, state that and skip.
- **E8, Legend sanity run.** The same E1 design on Legend only for rank consistency (not for fairness).

### 6. Recommended order
E0 (instrumentation, no behaviour change) then E1 (large baseline and bands) then E2 and E4 (cheap: roles and regression on E1 data) then E3 (counterfactual) then E6 (effectiveness) then E5/E7/E8. Decide the tuning proposal only after E1 to E4 agree; each tuning candidate is a later, separate approval and changes one lever at a time.

### 7. Risks and limitations of the AI-vs-AI simulation
- The player slot is AI-driven, so skill-dependent kits (Nyriel's blink and veil timing, Sorrel's aim and kiting, Zephyra's combos, Ilyra's positioning) are measured at script quality, not human quality. Win rate here is not human balance.
- Warrior AI uses the same scripts on all sides; a champion's AI script, role behaviour and the champion's stats cannot be separated by win rate alone (E3 and E6 help; a human test is needed to finish the job).
- Compositions have distinct champions per team and all 3 roles present. Real matches can have duplicates and any mix.
- Realm and difficulty effects are in the same sample; realm cells are small unless E1 is run.
- Ability attribution from events is approximate for zones and projectiles unless the optional `ability` event tag is approved.
- Interval widths assume independent matches; pair-level analysis is used for sides, and the two baseline columns above share seeds.
- The simulation does not include the real input path (touch, aiming), latency, frame rate or fun. Nothing here is a real-browser or device result.

### 8. Decisions needed from the reviewer
1. Approve the target band for adjusted Warrior win rate (proposed 45% to 55%).
2. Approve (or decline) the minimal non-behavioural `ability` tag on damage events for exact per-ability attribution; the default plan works without it.
3. Allow duplicate champions on one team for E3 only.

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

### ✓ Step 1: Deliver the audit and build a balance/pacing harness
The audit findings are written up and the numbers behind them can be reproduced with a committed tool.

- Turn the scratch 98-match simulation into `tests/tools/balance-sim.mjs` (outside `npm test`): capture vs timeout share, win rate per champion, realm and difficulty, ability cast counts, longest frozen-Relic stretch.
- Run it on a larger sample (more seeds, shuffled compositions, three difficulties) and record the results.
- Add a status table (Complete / Incomplete / Partial / Placeholder / Missing / Not verified) to `docs/GAME_DESIGN.md` and `docs/TEST_PLAN.md`; make no release-ready claim.

### ✓ Step 2: Fix Relic pacing and stalemates (Roadmap A1, D3)
Most simulated matches end by Relic capture instead of the 6:00 timer, without kills becoming the win condition.

- Tune `MATCH_CONFIG` in `js/game/match.js` (capture rate, stack bonus, drain, decay) using the harness.
- Only if tuning is not enough, add a small overtime rate increase after a set time.
- Adjust AI circle behaviour in `js/game/ai.js` so contested stalemates resolve.
- Add tests: capture-share band, no long frozen Relic, existing Relic tests still pass.

### ✓ Step 3: Champion balance audit and experiment infrastructure (audit only, no balance changes)
The Step 3 audit report exists, the new instrumentation reproduces the accepted Step 2 digest, and large-sample champion experiments have been run and written up. No champion, AI or config value is changed.

- Refactor `tests/tools/balance-sim.mjs` to export its setup helpers behind a main guard; confirm digest `cb624939` (Step 2 config) and `8c3cf954` (`--config baseCaptureRate=2.2`) are unchanged.
- Add `tests/tools/champion-audit.mjs` (outside `npm test`) with the E0 to E8 recorders: damage per slot, hit rate, CC seconds, shield absorbed, effective healing, circle time, alive time, cooldown utilisation, champion x role and champion x realm tables, composition regression inputs.
- Run E0 and E1 (about 1,200 Warrior matches per base seed, 2 base seeds), then E2 to E4; run E3 and E6 as time allows.
- Write `docs/reports/step3-champion-audit.md` (inventory, metrics and gaps, observations with sample sizes and intervals, experiments, order, limits) and keep raw output under `docs/reports/balance/step3-*`.
- Add only guard tests that do not depend on balance outcomes (harness reconciles with `unit.stats`, deterministic rerun). Run `node --check`, `npm run check`, `npm test` (109 tests must still pass). Do not commit or push. Stop and wait for approval.

### ✓ Step 3B: Apply approved champion balance changes (only after the Step 3 report is approved)
Champion win rates sit in the approved band and the AI uses all four abilities usefully.

- Change one lever at a time, chosen from the approved evidence; re-run the same seeds after each change.
- Improve a champion's `ABILITY_AI` before nerfing a stat if E3 and E6 point to script weakness.
- Add harness-based guard tests with loose bands; keep `tests/champions.test.mjs` green.
- Check ability feedback events in `js/render/fx.js`.

### ✓ Step 4: Complete realm distinction and hazard-aware AI (C1-C3)
Each realm measurably plays differently and the AI handles its hazards.

- Add AI steering for brambles and currents in `js/game/ai.js` and consider Initiate-level hazard behaviour.
- Tune Stormcrown, Dawnspire and other outliers in `js/data/realms.js` and `realm-mechanics.js`.
- Add per-realm harness metrics and tests, including AI pathing per terrain type in `tests/realms.test.mjs`.

### * Step 5: Team behaviour, feedback, audio and progression checks (D1, E1-E3, F1-F2)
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