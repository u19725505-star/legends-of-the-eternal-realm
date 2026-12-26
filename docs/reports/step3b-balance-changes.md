# Step 3B: AI role and champion adjustments (measured, AI-vs-AI only)

All numbers are Warrior difficulty, the paired design of Step 3 (E1: 1,204 pairs = 2,408 matches over base seeds 1000 and 2000, `champion-audit.mjs --run --label e1 --pairs 86`), 0 errors or invalid states in every run. Adjusted win rate = champion's team result when it is on one team and absent from the other, with intervals computed over pairs. **This measures AI-team balance, not human balance.** Raw data: `docs/reports/balance/step3b-*-e1-{1000,2000}.json.gz` (plain JSON inside gzip) and the original `step3-raw-e1-*`.

## Changes kept (applied in this order, each measured on the same seeds)

1. **Ilyra support-follow** (`js/game/ai.js`): a Support unit no longer picks a retreating ally as its follow target, and on the objective and defensive roles ignores allies farther than `relic.radius + 230` from the circle.
2. **Ranged objective fight leash** (`js/game/ai.js`): ranged units on the objective role choose their fight position within `relic.radius - 20` instead of `relic.radius + 110`. Melee keeps the old leash.
3. **Nyriel maximum health 860 to 960** (`js/data/champions.js`).

| Champion | Original (Step 3) | After 1 | After 1+2 | Final (1+2+3) | Circle share original to final |
|---|---|---|---|---|---|
| Dunmar | 72.4 ±3.0 | 73.9 | 66.1 | 65.3 ±3.2 | 32% to 36% |
| Auren | 71.8 ±3.0 | 71.6 | 68.3 | 68.5 ±3.1 | 30% to 34% |
| Thorne | 59.5 ±3.4 | 58.4 | 58.3 | 58.5 ±3.4 | 26% to 33% |
| Zephyra | 43.7 ±3.5 | 41.3 | 41.5 | 40.1 ±3.4 | 23% to 30% |
| Ilyra | 36.2 ±3.3 | 41.4 | 48.1 | 45.7 ±3.4 | 17% to 28% |
| Sorrel | 35.2 ±3.2 | 33.5 | 41.3 | 42.1 ±3.3 | 19% to 24% |
| Nyriel | 31.4 ±3.2 | 30.2 | 26.8 | 30.1 ±3.1 | 26% to 30% |
| RMS distance from 50% | n/a | | 13.9 pp | 13.2 pp | |

Ilyra's objective-role win rate went from 24.9% to 55.2% after step 2. Relic-ending share stayed at 78 to 79% (77.2% final); mean match duration 210 to 213 s. The first two changes are the ones the Step 3B evidence note proposed; both predictions (Ilyra and ranged circle time rise) were confirmed.

## Experiments rejected (reverted, not in the code)

| Candidate for Nyriel | Nyriel result | Verdict |
|---|---|---|
| Use Lunar Step offensively only above 65% health (keep it for escape) | 26.8% to 21.8% (deaths per minute 1.14 to 0.94) | Worse: the offensive blink is worth more than the saved escape. |
| Cast Veil first when retreating with an enemy within 450 | 26.8% to 26.9% | No effect. |

The Nyriel diagnostic (`tests/tools/nyriel-diagnostic.mjs`, output in `step3b-nyriel-diagnostic.txt`, 280 matches) found: 98% of her deaths happen while already retreating; retreats begin at about 21% health after about 390 damage in 3 s from 2+ nearby enemies; she retreats 32% of her alive time (17.6 episodes per unit); 77% of retreats end in recovery. Escape abilities were cast in 47% of retreats.

## What is not solved

- Against the 45 to 55% investigation band (an investigation target, not a requirement): Dunmar, Auren and Thorne are above it; Zephyra, Sorrel, Ilyra (just below) and Nyriel are below. Nyriel ends where she started (30.1% vs 31.4%): the health increase offset the loss relative to the improved ranged champions, it did not fix her. Her weakness looks structural (a burst assassin of 960 health in a 3v3 fight around a circle) and may be partly an AI-skill artefact that a human player would not share.
- No numeric reduction of Auren or Dunmar was applied. They remain the strongest by a clear margin; E3 (swap) earlier gave about +18 pp. The next candidate lever is a small health or shield trim, to be tested alone.
- The two baseline columns share seeds with the Step 3 data, so differences between columns are within-seed paired comparisons, but whether any of this is fun or fair for a human is unmeasured. Human playtesting is required.

## Guard tests
`tests/ai-roles.test.mjs` (4 tests): Ilyra ignores a retreating ally, still supports a near-circle hurt ally, ranged objective units pick fight goals inside the circle edge, melee keeps its wider leash. Two of the four fail on the previous `ai.js`.

## Digest note
After these changes `node tests/tools/balance-sim.mjs --seeds 30` gives digest `fd538cfe` (630 matches, 0 errors); the earlier accepted digests `cb624939` and `8c3cf954` describe the pre-3B AI and Nyriel health and are no longer reproducible on this branch by design (`git show a498da8:js/game/ai.js` reproduces them).

## Final measurement on the shipped code (after hazard-aware steering and ally assist were also added)

The table above was measured before two later AI changes (soft avoidance of brambles and drift compensation in currents for non-Initiate AI; a non-player ally walks to a human teammate fighting far from a quiet circle). The same E1 design (1,204 pairs per base seed, 2,408 Warrior matches, 0 errors or invalid states, commit 234e352 plus uncommitted work) was re-run on the final code. Raw data: `docs/reports/balance/step4-final-e1-{1000,2000}.json.gz`; analysis: `docs/reports/balance/step4-final-analysis.txt`.

| Champion | Final adjusted win % (pair-level 95% interval) | vs 50% | seed 1000 / seed 2000 |
|---|---|---|---|
| Auren | 66.8 ±3.2 | +16.8 | 66.5 / 67.1 |
| Dunmar | 65.2 ±3.2 | +15.2 | 64.9 / 65.6 |
| Thorne | 59.1 ±3.4 | +9.1 | 57.5 / 60.8 |
| Ilyra | 46.5 ±3.4 | -3.5 | 45.3 / 47.6 |
| Sorrel | 42.4 ±3.3 | -7.6 | 45.6 / 39.1 |
| Zephyra | 39.6 ±3.4 | -10.4 | 38.9 / 40.2 |
| Nyriel | 30.7 ±3.1 | -19.3 | 31.1 / 30.3 |

These agree with the "Final (1+2+3)" column within its interval, so the later changes did not shift champion balance measurably. **The investigation band (45 to 55%) is met only by Ilyra.** Auren, Dunmar and Thorne are above it, and Sorrel, Zephyra and Nyriel below. Nyriel is weakest on the objective role (16.4%) and best on the aggressive role (40.7%); Dunmar and Auren are weakest on the objective role (53 to 56%) and strongest elsewhere (70 to 73%). These gaps are AI-vs-AI results and are not established as human balance. No Auren, Dunmar or Nyriel change has been made; any such change is a separate single-lever experiment that needs approval.

## Health trims for Auren and Dunmar (one lever at a time, same 1,204 pairs per base seed)

Each row is a full re-run (2,408 Warrior matches, 0 errors or invalid states) with one change on top of the previous row. Adjusted win %, pair-level 95% interval about ±3.2.

| Change | Auren | Dunmar | Thorne | Ilyra | Sorrel | Zephyra | Nyriel |
|---|---|---|---|---|---|---|---|
| Before (shipped in 1d22dcb) | 66.8 | 65.2 | 59.1 | 46.5 | 42.4 | 39.6 | 30.7 |
| Auren max health 1000 to 920 | 63.7 | 66.0 | 58.6 | 48.0 | 41.0 | 40.2 | 32.9 |
| + Dunmar max health 1180 to 1080 | 64.0 | 62.0 | 61.2 | 47.7 | 40.0 | 40.4 | 35.2 |
| + Dunmar max health 1080 to 980 (**kept**) | 63.6 | 58.7 | 61.4 | 52.2 | 39.9 | 42.2 | 32.7 |
| Auren max health 920 to 840 (**rejected**, reverted) | 63.2 | 57.7 | 62.9 | 50.3 | 42.9 | 41.9 | 31.7 |

Kept: Auren 920, Dunmar 980. Raw data and analysis for the kept state: `docs/reports/balance/step5-final-e1-{1000,2000}.json.gz`, `step5-final-analysis.txt`.

Findings: Dunmar responds to health (about 3 to 4 pp per 100 health). **Auren does not**: 920 to 840 changed him by under 1 pp, so his edge comes from his abilities (shield, stun, knockback and slow), not his health pool. Further Auren health cuts would only make him fragile without changing his result. Differences between rows of 1 to 2 pp are inside the noise, and rows share seeds.

## Still not solved (this is not a balanced game)
- Outside 45 to 55%: Auren 63.6, Thorne 61.4, Dunmar 58.7 (above); Zephyra 42.2, Sorrel 39.9, Nyriel 32.7 (below). Only Ilyra is inside.
- Next single levers to test, each needing its own run: Auren Aegis shield value or Shield Bash stun time; Thorne Verdant Mending heal; Nyriel damage or Lunar Step cooldown; Sorrel and Zephyra basic damage. Nyriel is weakest on the objective role (about 16%), so her result is partly an AI-role effect.
- All of this is AI-vs-AI. No human has played these champions, so human balance is unknown.

