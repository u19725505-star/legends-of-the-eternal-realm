# Step 3 report: champion balance audit and experiment results

Status: **audit and experiment infrastructure complete and independently re-verified (section 14); the report was corrected after that review. Committed on the feature branch of draft PR #1; not merged.** No champion stat, ability, cooldown, damage, health, AI decision, `MATCH_CONFIG` value (accepted Step 2 `baseCaptureRate: 3.4`), tutorial, progression system or match duration was changed. All evidence is **AI-vs-AI simulation with the player slot driven by the AI**. No human, real browser or real device was involved, and none of the win rates below describe human-player balance. The game is not declared finished.

## 1. What was built

| File | Change |
|---|---|
| `tests/tools/balance-sim.mjs` | Setup helpers exported (`describeMatch`, `buildMatch`, `runMatch`, `digestOf`, statistics and table helpers) and the CLI wrapped in a `process.argv[1]` main guard. `runMatch` accepts an optional read-only observer (`onStart`, `onTick`, `onEnd`). The CLI and all numbers are unchanged. |
| `tests/tools/champion-audit.mjs` (new, outside `npm test`) | Observer recording per-appearance damage by source, hits, crowd control, shield and healing, circle time, Relic gain and drain, plus modes `--e0`, `--run` (paired, forced-role, no-player-flag, difficulty, counterfactual swap), `--analyze` (tables and regression). |
| `tests/champion-audit.test.mjs` (new, in `npm test`) | 6 guard tests that do not depend on balance outcomes: the observer is read-only, totals reconcile with `unit.stats`, re-runs are identical, swap and forced-role jobs change only what they claim to. |
| `docs/reports/balance/step3-*` | E0 outputs, the full analysis text (`step3-analysis.txt`) and the raw per-match data (`step3-raw-*.json.gz`, 28 files; the whole `docs/reports/balance/` folder is about 19 MB). |

No game file was edited. The ability-attribution tag on damage events was **not** introduced (see section 3 for the smallest change I would propose if you want exact per-slot damage).

## 2. E0: instrumentation validation (630 matches each, `docs/reports/balance/step3-e0-*.txt`)

| Check | Step 2 config | `baseCaptureRate=2.2` |
|---|---|---|
| Digest with observer attached | `cb624939` (expected `cb624939`) PASS | `8c3cf954` (expected `8c3cf954`) PASS |
| Matches ended, no invalid state | 630/630 | 630/630 |
| Sum of `stats.damage` vs damage events | worst relative error 1.1e-6 | 3.2e-7 |
| Damage buckets add up to the same total | PASS | PASS |
| `stats.healing` = effective-heal events + shield-granted events | 2.7e-6 | 1.5e-6 |
| Shield absorbed never above shield granted; circle time never above alive time | 0 violations | 0 violations |
| Re-running the first 12 matches reproduces every audit number | PASS | PASS |

The plain `balance-sim.mjs --seeds 30` run still gives `cb624939` after the refactor. `npm run check` passes and `npm test` runs **115 tests, 115 pass** (109 existing + 6 new).

## 3. What is exact, approximate or unavailable

| Measure | Status | How |
|---|---|---|
| Casts per slot, cooldown utilisation | exact | `cast` and `basic` events, alive time from unit state |
| Basic-attack damage, burn damage, zone damage | exact | the `kind` carried on every damage event |
| Instant ability damage in the cast tick | exact (28.8% of ability damage in E1: 9.94 M of 34.46 M) | event order: damage events precede their `cast` event |
| Delayed ability damage (projectiles, dashes, delayed zones, channels; about 72%) | **approximate** | credited to the unit's most recent ability cast within 12 s. Two abilities in flight at once can be mixed up. |
| "Casts with at least one hit", hit events per cast | approximate | same attribution |
| Effective healing, shield granted | exact | `heal` and `shield` events (and `stats.healing`) |
| Shield absorbed and expired unused | approximate | shields carry no owner, so a first-in-first-out ledger mirrors the game's shield array |
| Crowd-control seconds | approximate | sampled once per 1/60 s tick, credited through the status `src`. 2.3% of seconds have no source. |
| Circle time, alive time, deaths per alive minute | exact | unit positions and state, same circle test as the game |
| Relic gain and drain share | approximate | the meter change is split equally among that team's champions in the circle |
| Overheal, basic-attack hit rate, per-ability damage of sourceless effects (lava) | **unavailable** | the heal event carries only the gained amount; no hit event for basics |

Zone damage (for example Thorne's Briarfield) is exact for the champion but cannot be tied to a slot with the existing events.

**Smallest change if exact per-slot damage is wanted (proposal only, not implemented):** pass an optional `slot` through `dealDamage` opts into the `damage` event, set where projectiles, zones, dashes and channels are created (about six call sites in `combat.js` and `abilities.js`). Regression plan: the outcome digest must stay `cb624939`, and a test would assert that per-slot damage sums to `stats.damage`.

## 4. Method

- **Design:** the Step 1.5 paired design. A pair shares one seed, two compositions A and B (3 distinct champions each), the same roles by slot and the same spawn slots; it is played once with A as team 0 and once swapped. Warrior difficulty, 1/60 s step, full 6:00 clock, player slot AI-driven.
- **Champion effect (E1):** for champion *c*, only pairs where *c* is on exactly one composition count. The value is that composition's result (wins both halves 100%, one 50%, none 0%). One value per pair, so a champion is never counted twice per match, and the 95% interval is computed over pairs. This is a **team result with *c* on it**: teammates and opponents are in it (E3 and E4 address that).
- **Scale note:** this measure is larger than the Step 2 "vs side baseline" figures because pairs where *c* is on both compositions count as 0 there and are dropped here. E1 gaps versus the Step 2 figures: Dunmar +22 vs +16, Auren +22 vs +12, Thorne +10 vs +5, Zephyra -6 vs -5, Sorrel -15 vs -5, Ilyra -14 vs -13, Nyriel -19 vs -12. The ordering is the same and most magnitudes are about 1.4 times larger, as the dilution predicts, but Auren, Sorrel and Ilyra differ by more than that. Step 2 intervals were about ±7 pp, so this is a rough consistency check, not an exact conversion.
- **Samples:** E1 = 2 base seeds (1000, 2000) x 7 realms x 86 pairs = 1,204 pairs, 2,408 matches. The first 15 pairs per realm of seed 1000 are the same matches as the Step 2 Warrior sample. Seed 2000 is independent. Roles, realm and swap experiments: see the sections.
- **Reproduction:** `node tests/tools/champion-audit.mjs --run --label e1 --base-seed 1000 --pairs 86 --shard 0/2 --out F0.json` (and `1/2`), then `--analyze F*.json[.gz]`. Commands for every run are at the end.

## 5. E1: adjusted win rate (Warrior, 1,204 pairs, 2,408 matches, 0 errors or invalid states)

| Champion | Pairs | Adjusted win % ±95% | Seed 1000 | Seed 2000 |
|---|---|---|---|---|
| Dunmar | 595 | 72.4 ±3.0 | 72.1 | 72.8 |
| Auren | 589 | 71.8 ±3.0 | 69.9 | 73.7 |
| Thorne | 568 | 59.5 ±3.4 | 59.2 | 59.9 |
| Zephyra | 585 | 43.7 ±3.5 | 43.6 | 43.8 |
| Ilyra | 575 | 36.2 ±3.3 | 34.9 | 37.3 |
| Sorrel | 601 | 35.2 ±3.2 | 35.7 | 34.7 |
| Nyriel | 593 | 31.4 ±3.2 | 34.0 | 28.8 |

Every interval excludes 50%, and the two base seeds agree within a few points. This is the replication the Step 2 columns (same seeds) could not provide.

## 6. E2: role stratification

**E2a, champion x role in E1 (role of the slot the champion played; each cell about 180 to 230 pairs, about ±5 pp):**

| Champion | Objective | Aggressive | Defensive |
|---|---|---|---|
| Auren | 80.4 | 64.5 | 71.2 |
| Dunmar | 71.8 | 71.7 | 74.0 |
| Thorne | 64.0 | 57.1 | 57.1 |
| Zephyra | 44.3 | 41.6 | 45.0 |
| Sorrel | 36.4 | 31.8 | 36.9 |
| Nyriel | 32.8 | 33.3 | 27.4 |
| Ilyra | **24.9** | **44.8** | 37.9 |

Each champion spends 30 to 39% of its pairs in each role, so role exposure is balanced across champions.

**E2b, forced-role variants (all three slots on the same AI role; same seeds and compositions; 1,204 pairs each):**

| Champion | Mixed (E1) | All aggressive | All defensive | All objective |
|---|---|---|---|---|
| Auren | 71.8 | 50.0 | 70.0 | 78.2 |
| Dunmar | 72.4 | 58.7 | 68.2 | 71.4 |
| Thorne | 59.5 | 48.3 | 65.8 | 59.6 |
| Zephyra | 43.7 | 48.2 | 43.9 | 38.6 |
| Ilyra | 36.2 | 46.8 | 38.3 | 39.7 |
| Sorrel | 35.2 | 53.1 | 36.9 | 32.9 |
| Nyriel | 31.4 | 44.7 | 27.3 | 29.8 |

Reading (each cell about ±3 pp): with every AI on the aggressive role the spread collapses (Auren 50, Sorrel 53, Nyriel 45), while the objective and defensive roles reproduce the E1 ranking. So **the gaps are largely produced when the AI holds or defends the Relic**, not when it fights. This is consistent with the circle-time numbers in section 9, but it cannot say whether the cause is the kits or the AI scripts for those roles (an Ilyra on the objective role scores 25%, on the aggressive role 45%).

## 7. E3: counterfactual champion swap (strongest causal test)

840 bases (2 base seeds, 7 realms x 60 bases each; 5,880 matches). In each base the seed, realm, roles, spawn slots and the other five champions are fixed; **one slot on one team** takes each of the 7 champions. The effect is the swapped team's win probability relative to the mean of the 7 variants in the same base, with the base as the cluster. Duplicates were allowed **in this experiment only**; the real match composition rules are untouched.

| Champion in slot | All variants | Excluding duplicates on the same team |
|---|---|---|
| Auren | +19.3 ±2.4 pp | +17.0 ±2.9 |
| Dunmar | +18.0 ±2.5 | +18.8 ±2.7 |
| Thorne | +6.2 ±2.3 | +6.7 ±2.6 |
| Zephyra | -6.4 ±2.3 | -7.1 ±2.7 |
| Sorrel | -11.3 ±2.2 | -9.9 ±2.6 |
| Ilyra | -11.9 ±2.4 | -11.7 ±2.9 |
| Nyriel | -13.8 ±2.3 | -14.5 ±2.8 |

All seven intervals exclude 0 and the ordering matches E1. By role, Ilyra's swap effect is worst on the objective role (-19 ±5) and Sorrel's is worst off the objective role (-4 objective vs -12 and -14); Auren is +21 on objective and +13 aggressive. Outcomes of different variants in one base diverge chaotically, so each variant is a noisy sample. The per-role cells have 170 to 225 bases (about ±5 pp).

## 8. E4: composition-adjusted effect (logistic regression on all 2,408 E1 matches, cluster-robust by pair)

| Champion | Centred log-odds | Approximate win effect (25 x log-odds) |
|---|---|---|
| Dunmar | +1.121 | +28.0 ±3.6 pp |
| Auren | +1.093 | +27.3 ±3.5 |
| Thorne | +0.481 | +12.0 ±3.3 |
| Zephyra | -0.335 | -8.4 ±3.4 |
| Ilyra | -0.699 | -17.5 ±3.4 |
| Sorrel | -0.702 | -17.5 ±3.4 |
| Nyriel | -0.958 | -23.9 ±3.5 |

The "approximate win effect" is 25 x the log-odds, a linearisation that is only accurate near 50%. For the large coefficients it overstates the exact logistic change from 50% by about 2 to 3 pp (exact: Dunmar +25.4, Auren +24.9, Nyriel -22.3, Thorne +11.8, Sorrel -16.9, Ilyra -16.8, Zephyra -8.3); the log-odds are the quantity to trust. The side intercept is 49.0% (log-odds -0.042, SE 0.046), so sides are even. The ranking matches E1 and E3, so teammates and opponents are not what separates the champions at the roster level. The descriptive teammate and opponent tables (section E4b of `step3-analysis.txt`, no intervals) hint at larger differences for specific pairings (for example Nyriel with Sorrel 20%, Dunmar against Nyriel 81%), but those cells have about 180 to 320 pairs and are hypothesis-generating only.

## 9. E6: effectiveness profile versus usage (E1 data, 14,448 appearances; per-appearance means, cluster-robust ±95%)

| Champion | Circle share of alive time | Deaths per alive-min | Damage | Damage taken | Effective healing | Shield granted | Hard CC s (~) |
|---|---|---|---|---|---|---|---|
| Dunmar | 32% | 0.70 | 8,215 | 10,118 | 0 | 1,950 | 52 |
| Auren | 30% | 1.13 | 7,647 | 10,691 | 0 | 5,474 | 43 |
| Nyriel | 26% | 1.12 | 8,574 | 9,379 | 0 | 0 | 20 |
| Thorne | 26% | 0.71 | 5,189 | 6,760 | 4,380 | 0 | 109 |
| Zephyra | 23% | 1.04 | 8,909 | 4,966 | 0 | 0 | 47 |
| Sorrel | 19% | 0.54 | 10,462 | 4,208 | 0 | 0 | 30 |
| Ilyra | 17% | 0.57 | 2,845 | 6,406 | 6,053 | 3,112 | 46 |

Observations (not conclusions):
- **Circle share lines up with the ranking** (Dunmar, Auren highest; Ilyra, Sorrel lowest). Sorrel deals the most damage and takes the least, yet is rarely in the circle. Output does not convert into Relic presence for her.
- **Usage versus effect.** Every slot is used (cooldown utilisation 50 to 98%), but several heavily used abilities have little measurable direct effect: Nyriel's Veil (a3) is cast 14 times per appearance and has 7 damage per cast with about 6% of casts followed by a hit; Nyriel's Lunar Step (a2) about 21 damage per cast and 21% hit. Thorne's a2, a3 and ultimate average under 3 damage per cast (they are heal and control abilities; their effect shows in the heal and CC columns, not in damage). Sorrel's trap (a2) and Flare Dash (a3) are used at 53 to 55% utilisation with about 35% of casts followed by a hit.
- **Auren:** 73% of the shields he grants are absorbed (4,006 of 5,474). Dunmar's ultimate averages 233 damage per cast and 1.7 targets.
- **Ilyra:** about 80% of her damage is basic attacks; her a1, a3 and ultimate average 0.6 damage per cast or less (support effects). Her heal and shield output is the largest of the roster, but it is not reflected in a win rate at the roster level.
- The "relic gain" and "drain" shares (65 to 93 per appearance) are similar across champions because they are shared by presence. Circle time is the more informative measure.
- Abilities whose damage is (almost) entirely same-tick, so mostly exact: Auren's a3 (79 per cast, 100%), Dunmar's a1 (83, 100%) and Zephyra's Chain Lightning a2 (118, 89%, still labelled approximate in the table because it is below the 90% cut-off). All other ability damage is approximate.
Complete tables: `docs/reports/balance/step3-analysis.txt` (E6a, E6b, E6c).

## 10. E5, E7, E8

- **E5 champion x realm** (about 70 to 100 pairs per cell, about ±8 to 10 pp): the ranking holds in almost every realm. Notable cells: Dawnspire is Sorrel's weakest (28), Stillwater is Nyriel's best (39), Ironhold is Thorne's weakest (51, interval includes 50). 42 of 49 cells exclude 50%, simply because the champions differ from 50% overall; that is not evidence of realm effects. The relevant question is whether a champion's cell differs from that champion's own pooled rate, and with intervals of about ±8 to 10 pp almost none do, so single-cell realm differences are not established.
- **E7, player flag cleared on both teams** (same 1,204 pairs): all seven adjusted rates stay within about 3 pp of E1 (Auren 74.2, Dunmar 73.2, Nyriel 30.9). The slot-0 "player" targeting bias is not what drives the ranking.
- **E8, Legend** (team 1 buffed in both halves of every pair): the ranking is nearly unchanged (Nyriel last again; Auren and Dunmar first), but the range compresses (Auren 62.7, Nyriel 38.6) because the buffed side wins more halves, which turns pairs into 50% splits. This is a ranking-consistency check only.

## 11. Limits and risks

- **AI-driven player slot.** Skill-dependent kits (Nyriel's blink and veil, Sorrel's aim, Zephyra's combos, Ilyra's positioning) are measured at script quality. A weak AI script and a weak kit cannot be separated by win rate alone. **None of this is human balance.**
- **Role dependence.** E2 shows the results depend strongly on the AI role: the gaps almost vanish with all-aggressive AIs. The Warrior AI scripts and Relic pacing together shape the ranking.
- **Composition rules.** Real matches may include duplicates and any mix. The paired design uses 3 distinct champions per team. E3 allows duplicates and was checked with and without them.
- **Approximate measures** are listed in section 3. The largest limitation is per-slot damage: only about 28% of ability damage is exact.
- **Statistics.** Intervals use pairs (or E3 bases) as independent units; champions within one pair are correlated with each other. E1 seed 1000 partly overlaps the Step 2 sample. The regression assumes additive champion effects; no interactions.
- **Overlap with Step 2.** The first 15 pairs per realm of E1 seed 1000 are the Step 2 Warrior matches, so E1 is not an entirely new sample for seed 1000; seed 2000 is.
- **Not measured:** feel, readability, fun, human skill, touch input, frame rate, audio.

## 12. Findings for review, and decisions needed before Step 3B

The three independent measures (E1 pair results, E3 swaps, E4 regression) agree: Dunmar and Auren are far above the roster mean, Thorne moderately above, Zephyra moderately below, Sorrel, Ilyra and Nyriel clearly below. The E3 counterfactual gaps range from +19 to -14 pp. Circle presence tracks the ranking, and role changes it a lot. I did not change anything. Questions for you:

1. **Band definition.** The proposed 45-55% band was an investigation target. In E1 five of seven champions are outside it, but E1 is a team-result measure and the E3 "swap" effect (win probability change versus the roster mean) is the more direct quantity. Which should define the target band?
2. **Which lever first in Step 3B.** The evidence points more at how the AI roles use each kit (Ilyra on the objective role, Sorrel and Nyriel doing better when fighting) than at raw stats, so one possible order is: (a) ability or role AI for Ilyra, Nyriel and Sorrel, (b) only then numeric changes to Auren and Dunmar. This is a suggestion, not applied.
3. **Per-slot damage.** Is approximate attribution enough, or do you want the optional damage `slot` tag proposed in section 3?
4. **Human check.** Whether any of this holds for a human controlling these champions needs human play.

## 13. Commands run

```
node --check tests/tools/balance-sim.mjs
node --check tests/tools/champion-audit.mjs
node tests/tools/balance-sim.mjs --seeds 30 --quiet                                # digest cb624939 (after the refactor)
node tests/tools/balance-sim.mjs --seeds 30 --quiet --config baseCaptureRate=2.2   # digest 8c3cf954
node tests/tools/champion-audit.mjs --e0 --expect cb624939 --verify 12 --quiet
node tests/tools/champion-audit.mjs --e0 --config baseCaptureRate=2.2 --expect 8c3cf954 --verify 12 --quiet
node tests/tools/champion-audit.mjs --run --label e1 --base-seed 1000|2000 --pairs 86 --shard 0/2|1/2 --quiet --out ...
node tests/tools/champion-audit.mjs --run --label e2-objective|e2-aggressive|e2-defensive --forced-role <role> --base-seed 1000|2000 --pairs 86 ...
node tests/tools/champion-audit.mjs --run --label e7 --no-player-flag --base-seed 1000|2000 --pairs 86 ...
node tests/tools/champion-audit.mjs --run --label e8 --difficulty legend --base-seed 1000|2000 --pairs 86 ...
node tests/tools/champion-audit.mjs --run --label e3 --design swap --bases 60 --base-seed 5000|6000 ...
node tests/tools/champion-audit.mjs --analyze docs/reports/balance/step3-raw-*.json.gz > docs/reports/balance/step3-analysis.txt
npm run check
npm test            # 115 tests, 115 pass (109 existing + 6 new)
```

Runs used commit `3a4e693` plus the uncommitted tool edits. Total simulation time was roughly 25 minutes on 2 CPU cores.

## 14. Independent verification (review pass after Step 3)

Done with `tests/tools/verify-step3-report.mjs` (new, outside `npm test`; own pair, swap, ratio and logistic code that shares nothing with `champion-audit.mjs`) plus re-runs of the existing tools:

| Item | Result |
|---|---|
| E0 digests | Re-run: `balance-sim.mjs --seeds 30` gives `cb624939`; with `--config baseCaptureRate=2.2` gives `8c3cf954`; 630 matches each, 0 errors. |
| Saved analysis | `--analyze docs/reports/balance/step3-raw-*.json.gz` regenerates `step3-analysis.txt` byte for byte. |
| E1 | All seven adjusted rates, intervals, pair counts (1,204 pairs, 2,408 matches), per-seed values, team-0 win 49.3%, 0 invalid states: identical. |
| E2a/E2b | Identical (champion x role cells, three forced-role runs). |
| E3 | "All variants" and "excluding same-team duplicates" columns and the per-role cells reproduce; 840 complete bases, 5,880 matches. Note: the no-duplicate column re-centres on the non-duplicate variants of each base (not on all seven), which is why a naive recomputation gives slightly different values. |
| E4 | Independent unregularised logistic fit reproduces every centred coefficient and the 49.0% side intercept. Cluster-robust intervals were not independently recomputed. |
| E5, E6, E7, E8 | Cell values, circle shares, deaths per minute, damage, healing, shield figures, E7 and E8 tables: identical. |
| Exact attribution share | 28.8% of ability damage is same-tick (exact); disclosed in sections 3 and 11. |

Corrections made to this report in the review: the stale "nothing is committed" status, the E4 effect column (now explained and with exact conversions), the claim that Zephyra's Chain Lightning was the only mostly-exact ability, the misleading "by chance" remark about E5 cells, and the exact-share figure (28.8% rather than "about 28%"). No experiment number changed.

Not verified by this pass: the simulation's per-event instrumentation beyond the E0 reconciliation checks (damage, healing and shield totals against `unit.stats`), the cluster-robust standard errors of E4, and anything about human play.
