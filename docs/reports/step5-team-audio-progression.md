# Step 5: team behaviour, sound coverage and progression pacing

AI-driven simulation and static checks only. No human, real browser or real device was involved.

## 1. Team coordination (D1)
- `js/game/ai.js`: a defensive-role ally now enters a new `assist` mode and moves to a **human** teammate who is fighting more than `relic.radius + 220` from the circle with enemies within 480 of them, provided the circle is quiet (no enemy within 520), not contested, and the team is not in "desperate" mode. AI-driven players (autopilot, used by every balance simulation) are never "backed up", so none of the balance runs are affected.
- Not measured by the harness (it has no human player); verified by `tests/ai-roles.test.mjs` (human player draws the ally, autopilot does not). How it feels to a human is unverified.
- Existing team behaviour kept: roles (objective, aggressive, defensive), focus fire, retreat, the Step 3B Ilyra follow rule, and ranged circle-edge positioning.

## 2. Sound coverage (E2)
- New `js/core/audio-events.js` holds the event-to-sound rules; `js/main.js` plays whatever `soundsFor(event, ctx)` returns. Four new synthesized sounds in `js/core/audio.js`: `zap` (lightning bolts), `boom` (quakes, vent and Sunburst bursts), `warn` (telegraph of a neutral hazard), `thunder` (Stormcrown strikes). The forfeit end is silent as before.
- Before: bolt, quake, zone and burst events (chain lightning, heavy slams, all hazards) played no sound. After: every one of the 18 emitted event types is either mapped or listed in `SILENT_EVENTS` with a reason (`ring`, `damage`, `projectileEnd`, `channelTick`).
- `tests/audio-coverage.test.mjs` (4 tests) scans `js/game/*.js` for every `emit('...')`, fails on an unmapped event or a stale entry, checks every sound name exists in `SOUNDS`, and plays 90 s of Stormcrown and Ironhold to confirm the hazards produce `warn` plus `thunder` or `boom`.
- Not verified: how the sounds actually sound, relative volume, iOS unlock behaviour with the new sounds. Per-champion ability sounds still share the generic `cast` and `ult` sounds (every champion's casts are audible but not individually distinct).

## 3. Progression pacing (F1)
`tests/tools/progression-sim.mjs` plays real matches into the real `Progression` (output `docs/reports/balance/step5-progression-150.txt`): 150 autopilot matches (Warrior), three per simulated day.

| Matches | Level | Achievements |
|---|---|---|
| 1 | 3 | 4 / 17 |
| 10 | 9 | 13 / 17 |
| 50 | 21 | 16 / 17 |
| 150 | 38 | 16 / 17 |

- All 21 cosmetics were owned by match 27; 6 cosmetics and 4 achievements arrive in the very first match; 86% of offered daily challenges were completed; only "Legend of Legends" (win on Legend) stayed locked.
- Reading: the early game is generous and the content is largely exhausted in roughly 30 matches (about 1.5 hours). The level curve itself is reasonable (cap level 50 needs about 255 such matches). The autopilot wins 77% and plays more efficiently than a typical human, so a human will be slower; I did **not** change reward numbers without human data. Recommended follow-up if playtesters find it too fast: gate several early cosmetics behind harder achievements and add a repeatable late-game goal.
- `tests/progression-pacing.test.mjs` (3 tests): rewards are finite and positive for real match results, levels never decrease, every daily challenge is completable within 14 simulated matches, and the level cap is not reachable in 30 matches.

## Checks
`npm run check` passes; `npm test`: 131 tests, 131 pass.
