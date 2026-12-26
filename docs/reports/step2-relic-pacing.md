# Step 2 report: Astral Relic pacing

Status: **candidate change, awaiting review. Not committed, not pushed.** This is a pacing change measured with AI-vs-AI simulation only. No human, real browser or real device has played the result, so feel, fairness and fun are **not verified**. The game is not declared finished.

## The change

| File | Change |
|---|---|
| `js/game/match.js` | `MATCH_CONFIG.baseCaptureRate` 2.2 -> **3.4**. `stackBonus` 0.45, `drainFactor` 1.2, `idleDecay` 0.6 and `timeLimit` 360 are unchanged. No overtime, no AI, champion, realm or tutorial changes. |
| `tests/tools/balance-sim.mjs` | New `--config k=v,...` option to override `MATCH_CONFIG` for an experiment without editing the game. With no override the digest is identical to Step 1.5 (`8c3cf954`). |
| `tests/game.test.mjs` | The solo-capture test now derives its expected rate from `MATCH_CONFIG` instead of hard-coding about 2.2 %/s (same behaviour assertions). |
| `tests/realms.test.mjs` | The Dawnspire Sunburst test sets a slow capture rate so a lone capturer cannot win before the first Sunburst (30 s). The Sunburst assertions are unchanged. |
| `tests/relic-pacing.test.mjs` (new) | 14 fixed Warrior matches (2 per realm): at least 60% end by capture, no Relic frozen 25 s or longer, tie-break endings only on a level Relic, valid progress values, time limit still 360. It fails on the old 2.2 rate (6 of 14 captured) and passes on 3.4. |

How the rule works (`Match.updateRelic`): with only one team in the circle, its meter rises by `baseCaptureRate * (1 + stackBonus * (n - 1))` per second, and the other team's meter falls by that rate times `drainFactor`. With both teams inside, nothing moves (contested). With nobody inside, both meters fall by `idleDecay`. The first meter to reach 100% wins. At the 6:00 limit the higher meter wins, then kills, then damage.

## Method

- Harness: `tests/tools/balance-sim.mjs`, the corrected paired-seed design from Step 1.5. Each seed pair plays the same two compositions once on each side, with the same roles and spawn slots on both teams.
- Sample: 630 matches = 7 realms x 3 difficulties x 30 seeds (15 pairs per cell), base seed 1000, 1/60 s step, full 6:00 clock, player slot AI-driven.
- Every experiment ran the **same 630 matches** and changed **one variable at a time**, so differences come from the config, not from different seeds.
- Cell sizes are small: realm x difficulty cells have 30 matches (about ±17 pp), difficulty rows 210 (about ±7 pp).

## Experiments (one variable at a time, 630 matches each)

Capture% / timer% / mean duration (s). Raw reports: `docs/reports/balance/step2-exp-*.txt`.

| Candidate | Initiate | Warrior | Legend |
|---|---|---|---|
| Baseline (2.2, 0.45, 1.2, 0.6) | 79 / 21 / 212 | **39 / 61 / 304** | 63 / 37 / 252 |
| `baseCaptureRate` 2.8 | 86 / 14 / 176 | 59 / 41 / 251 | 79 / 21 / 201 |
| `baseCaptureRate` 3.2 | 91 / 9 / 150 | 73 / 27 / 218 | 84 / 16 / 173 |
| **`baseCaptureRate` 3.4 (chosen)** | **91 / 9 / 141** | **76 / 24 / 212** | **88 / 12 / 160** |
| `baseCaptureRate` 4.0 | 96 / 4 / 110 | 88 / 12 / 166 | 97 / 3 / 127 |
| `idleDecay` 0.2 (rate 2.2) | 82 / 18 / 200 | 48 / 52 / 281 | 69 / 31 / 241 |
| `drainFactor` 0.6 (rate 2.2) | 99 / 1 / 155 | 90 / 10 / 211 | 95 / 5 / 172 |
| `drainFactor` 2.0 (rate 2.2) | 59 / 41 / 254 | 20 / 80 / 330 | 40 / 60 / 299 |

Findings:
- **`baseCaptureRate`** moves Warrior capture smoothly. 3.2 to 3.4 lands in the 70-80% target (73% and 76%). 2.8 is too low, 4.0 is too fast.
- **`idleDecay`** has a weak effect (+9 pp Warrior capture at 0.2). It only matters while the circle is empty.
- **`drainFactor`** is a strong, opposite-direction lever. Higher drain makes each team erase the other's progress and pushes matches to the timer (80% timeouts at 2.0). Lower drain makes matches end by capture even more (90% at 0.6) but weakens the defend-and-contest dynamic, so I did not choose it.
- 3.4 was picked because it sits in the middle of the band (76%) with sides still fair. 3.2 would also have been acceptable.

## Result of the chosen config (final run, digest `cb624939`)

Files: `docs/reports/balance/step2-final-630.txt` and `.json`. The digest is identical to the 3.4 experiment, and `--verify 10` re-ran 10 matches with identical outcomes.

| Measure | Accepted baseline (Step 1.5) | Step 2 |
|---|---|---|
| Warrior capture endings | 39% | **76%** (target 70-80%) |
| Warrior timer endings | 61% | 24% |
| Warrior mean duration | 304 s | 212 s |
| All matches, capture / timer | 60% / 40% | 85% / 15% |
| Initiate capture / mean duration | 79% / 212 s | 91% / 141 s |
| Legend capture / mean duration | 63% / 252 s | 88% / 160 s |
| Longest frozen Relic stretch | 18.0 s | 15.1 s |
| Per-match longest frozen: median / p90 / p99 | 5.1 / 9.1 / 13.4 s | 4.7 / 8.7 / 12.8 s |
| Errors / non-finite or out-of-range states | 0 / 0 | 0 / 0 |

### Team-side fairness (paired, pair-level 95% interval)

| Difficulty | Pairs | Team 0 win | Team 0 won both | Team 1 won both | Same composition won both |
|---|---|---|---|---|---|
| Initiate | 105 | 91% +-4 | 82% | 0% | 18% |
| Warrior | 105 | **53% +-5** (was 49% +-6) | 17% | 10% | 72% |
| Legend | 105 | 11% +-4 | 0% | 77% | 23% |

Warrior sides are still consistent with 50/50. Initiate and Legend gaps are the game's difficulty scaling, which only affects team 1.

### By realm, Warrior only (30 matches per cell, about +-17 pp)

| Realm | Capture before -> after | Timer before -> after | Mean duration before -> after |
|---|---|---|---|
| Dawnspire | 30% -> 67% | 70% -> 33% | 328 s -> 251 s |
| Moonveil | 27% -> 77% | 73% -> 23% | 317 s -> 205 s |
| Verdant | 40% -> 67% | 60% -> 33% | 299 s -> 230 s |
| Cinderfall | 67% -> 93% | 33% -> 7% | 281 s -> 175 s |
| Stormcrown | 40% -> 83% | 60% -> 17% | 290 s -> 195 s |
| Stillwater | 30% -> 73% | 70% -> 27% | 316 s -> 223 s |
| Ironhold | 40% -> 73% | 60% -> 27% | 296 s -> 204 s |

All realms pooled (all difficulties, 90 matches each): capture 81-90%, timer 10-19%, team-0 win 47-58%.

### Every realm x difficulty cell (capture% / mean duration s)

| Realm | Initiate | Warrior | Legend |
|---|---|---|---|
| Dawnspire | 93 / 128 | 67 / 251 | 83 / 182 |
| Moonveil | 100 / 131 | 77 / 205 | 73 / 191 |
| Verdant | 100 / 126 | 67 / 230 | 93 / 143 |
| Cinderfall | 90 / 154 | 93 / 175 | 87 / 165 |
| Stormcrown | 80 / 144 | 83 / 195 | 83 / 166 |
| Stillwater | 93 / 166 | 73 / 223 | 97 / 110 |
| Ironhold | 83 / 141 | 73 / 204 | 97 / 165 |

## Regressions, concerns and limits

- **Realm spread.** Dawnspire and Verdant Warrior (67%) are just under the 70% target; Cinderfall (93%) is above it and the fastest realm (175 s). With +-17 pp per cell these gaps are not established, but Cinderfall is the likeliest "too fast" case and Dawnspire/Verdant the likeliest "still slowish". A realm-specific look belongs to Step 4 (realm tuning), not to a global config change.
- **Initiate is now quicker.** Mean 141 s (was 212 s), 91% capture, team-0 win 91% (was 93%). Win rate is unchanged within noise, but the stomp is faster. It is not "effortless" by the numbers (about 9% of Initiate matches still go to the clock and team 1 takes some), but whether it feels fair to a new human is **not verified**.
- **Legend.** Team-0 win is 11% +-4 (was 14% +-5), unchanged within noise. In this harness team 0 is Warrior AI with the AI driving the player slot, so this does not show how winnable Legend is for a human. The Legend scaling itself was not touched, as instructed, and I cannot claim "challenging but winnable" from this data. Needs human play.
- **Stalemate (D3).** The longest frozen stretch fell from 18.0 s to 15.1 s, only because matches end sooner. The AI circle behaviour was not changed (restriction), so contested stretches of 12-15 s still occur.
- **Champion win rates (Warrior, vs side baseline)** are listed in the final report; they were not tuned here. Dunmar +16, Auren +12, Thorne +5, Sorrel -5, Zephyra -5, Nyriel -12, Ilyra -13. Ilyra moved from -8 to -13 and Dunmar from +14 to +16, within about +-7 pp noise but worth watching in Step 3. Cast coverage is unchanged: every slot is cast in at least 94% of appearances (Ilyra's ultimate 94%, Thorne's 99%, Sorrel's a2 and a3 99%).
- **Overtime not added.** Configuration tuning alone reached the target, so the optional mild overtime was not needed.
- **Not measured:** human play, real browser or device, touch controls, audio, frame rate. The 6:00 limit is preserved and kills are still only a tie-break after a level Relic.
- **Raw per-match records** for the original baseline and the corrected baseline are kept in `docs/reports/balance/step1-baseline-630.records.json` and `step1.5-balanced-630.records.json`. The Step 2 JSON files hold summaries only (`--no-records`).

## Commands run

```
node --check tests/tools/balance-sim.mjs
node tests/tools/balance-sim.mjs --seeds 30 --quiet                                # 8c3cf954 (baseline digest)
node tests/tools/balance-sim.mjs --seeds 30 --quiet --config baseCaptureRate=2.2   # 8c3cf954 (override is inert)
node tests/tools/balance-sim.mjs --seeds 30 --config baseCaptureRate=2.8|3.2|3.4|4.0 --no-records --json ...
node tests/tools/balance-sim.mjs --seeds 30 --config idleDecay=0.2 ...
node tests/tools/balance-sim.mjs --seeds 30 --config drainFactor=0.6|2.0 ...
node tests/tools/balance-sim.mjs --seeds 30 --verify 10 --json docs/reports/balance/step2-final-630.json --no-records   # on the edited game, cb624939
node /tmp/old-rate-run.mjs   # new pacing test run against baseCaptureRate=2.2: fails (6/14), as intended
npm run check
npm test                     # 109 tests, 109 pass, 0 fail, 0 skipped
```

## Report files (`docs/reports/balance/`)

- `step1-baseline-630.txt` and `.records.json`: the original (asymmetric) baseline.
- `step1.5-balanced-630.txt` and `.records.json`: the accepted corrected baseline.
- `step2-exp-bcr-2.8|3.2|3.4|4.0.txt`, `step2-exp-idle-0.2.txt`, `step2-exp-drain-0.6|2.0.txt`: single-variable experiments.
- `step2-final-630.txt` and `.json`: the chosen configuration on the edited game.
