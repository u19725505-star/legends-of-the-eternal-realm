# Step 4: realm hazards and hazard-aware AI (measured, AI-vs-AI only)

## Change
`js/game/ai.js` steering (`steer`) now:
- routes around **bramble** patches (a soft obstacle: weaker swerve than pillars; skipped when the unit's goal or the unit itself is inside the patch, when retreating, and on **Initiate**),
- **compensates water currents** (`currentPush`, `compensateCurrent`): the unit steers against the drift so its net movement still points at its goal (not on Initiate),
- keeps the existing pillar and lava avoidance for every difficulty.
No realm data, `MATCH_CONFIG` or champion value was changed in this step. The realm outliers listed in the audit (Stormcrown, Dawnspire, Moonveil) were re-measured after the Step 2 pacing change and the Step 3B AI changes and are inside the 70 to 80% Warrior capture target, so I did not retune `realms.js` (see table).

## Measurements (`balance-sim.mjs --seeds 30`, 630 matches, digest `aed30a33`, 0 errors, 0 invalid states)
Full output: `docs/reports/balance/step4-630.txt` (+ raw `step4-630.json.gz`).

| Realm, Warrior (30 matches each, about ±17 pp) | Relic capture endings | Mean duration |
|---|---|---|
| Dawnspire | 73% | 244 s |
| Moonveil | 73% | 258 s |
| Verdant | 80% | 207 s |
| Cinderfall | 97% | 176 s |
| Stormcrown | 93% | 176 s |
| Stillwater | 90% | 171 s |
| Ironhold | 83% | 170 s |

Overall: 88% capture endings (Step 2: 85%), Warrior 84% (Step 2: 76%), team-0 win 50% overall and 50% ±7 at Warrior (sides remain fair). Initiate 91%, Legend 90% capture. Realm cells are small: differences between realms below about 17 pp are not established. Cinderfall (97%, 176 s) remains the fastest realm.

## Hazard-steering A/B (480 matches: Stillwater and Verdant, Initiate and Warrior, 120 seeds per cell)
Files `step4-stillwater-verdant-before.txt` (committed 3B code) and `...-new.txt`.

| Cell | Capture endings before | after |
|---|---|---|
| Stillwater Warrior | 74% | 82% |
| Verdant Warrior | 71% | 79% |
| Stillwater Initiate | 92% | 87% |
| Verdant Initiate | 94% | 98% |

The Warrior gains are in the intended direction. Initiate (which does not use the new steering) moved in both directions within noise (±5 to 6 pp).

## Observations and limits
- **Frozen Relic:** the longest frozen stretch in the 630-match run is 27.0 s (Stillwater, Initiate). The same stretch exists in the committed 3B code (33.0 s there), so this step did not cause it; it is a contested stalemate (both teams in the circle) that the AI does not resolve. It is rare (a few matches per hundred reach 20 s). Not fixed here; the Relic pacing test still passes (limit 25 s over its 14 fixed Warrior matches).
- AI-vs-AI only. Whether a bramble or current feels fair for a human, and whether the hazards are readable, is unverified.
- Brambles only slow units by 25%; the avoidance is deliberately mild so units still cross them when there is no sensible detour.

## Tests
`tests/ai-hazards.test.mjs` (4 tests): Warrior swerves around a bramble patch and Initiate does not; no detour when the goal is inside the patch; the current drift is cancelled; no push outside currents. The bramble and current assertions fail without the new steering (the first test compares Warrior with Initiate on identical positions).
