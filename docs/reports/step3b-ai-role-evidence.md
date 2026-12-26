# Step 3B evidence: AI role behaviour for Ilyra, Nyriel and Sorrel (proposal only)

Status: **investigation only. No champion stat, ability, cooldown, AI behaviour or `MATCH_CONFIG` value was changed.** All evidence is AI-vs-AI simulation (Warrior difficulty, player slot driven by the AI); none of it is human-player balance. The proposals below need your approval before any change.

## 1. What was measured

`tests/tools/role-diagnostic.mjs` (new, read-only, outside `npm test`) samples every unit's AI state each 1/60 s tick of 280 paired Warrior matches (7 realms x 20 pairs x 2 halves, base seed 1000; 0 errors or invalid states). Raw output: `docs/reports/balance/step3b-role-diagnostic.txt`. It reports, per champion and AI role, the share of alive time in each AI mode, the share inside the Relic circle and the mean distance from the circle. The sample is smaller than E1 (about 55 to 115 units per champion and role), so differences of a few points are noise; only the large contrasts below are used.

Context from the Step 3 report (verified in the review pass): Ilyra scores 25% on the objective role and 45% on the aggressive role; with every AI on the aggressive role the champion gaps collapse; circle share of alive time is Dunmar 32%, Auren 30%, Nyriel 26%, Thorne 26%, Zephyra 23%, Sorrel 19%, Ilyra 17%. The circle radius is 165 to 190 depending on the realm.

## 2. Findings

**Ilyra (support follow rule, `js/game/ai.js` lines 193-203).**
- On the objective role she is in `support` mode 17% of her alive time, and only 25% of that time is spent inside the circle. On the defensive role it is 6% (31% inside).
- While in support mode, her goal points at a **retreating** ally 29% of the time. A retreating ally is walking to its own ward, so she follows it out of the circle toward her base.
- Her circle share on the objective role is 21%, against 34% (Thorne), 41% (Auren) and 41% (Dunmar) for the same role.
- The rule has no condition on where the ally is, whether it is retreating, or whether the Relic is being contested.

**Ranged champions (Sorrel, Zephyra, Ilyra; `engageGoal`, lines 216-243).**
- In `fight` mode with the objective role the goal is clamped to `relic.radius + 110` (about 285 units), which is outside the circle (about 175). With the defensive role it is `radius + 230`. A ranged unit that also kites to 0.72 of its range therefore fights from outside the circle.
- Share of `fight` time spent inside the circle, objective role: Dunmar 48%, Auren 45%, Nyriel 39%, Thorne 30%, Zephyra 22%, Ilyra 19%, **Sorrel 18%**. Sorrel spends 61% of her life in fight mode, so most of her objective-role time is spent fighting from outside the circle. When she is in `capture` mode (no target near the Relic) she is inside 65% of the time, as much as anyone.
- This matches the earlier observation that Sorrel deals the most damage and takes the least, yet has the second-lowest circle share (19%), and that she does best (53%) when all AIs are aggressive and circle presence matters less.

**Nyriel.**
- She is in `retreat` mode 30 to 33% of her alive time on every role (roster mean about 19%), at a mean distance of about 600 units from the circle, and still has 1.12 deaths per alive-minute. The retreat thresholds are fractions of health (`RETREAT_HP`: 0.30, 0.22, 0.35 by role) and Nyriel has below-average health (860; the roster runs from 760 to 1180), so ordinary exchanges push her under them often.
- This diagnostic shows **how much** she retreats but not **why** (which hits take her under the threshold, how long retreats last, whether she dies after leaving). I do not have evidence for a specific fix yet.

## 3. Proposed changes (not applied)

Each is one lever; re-run the same E1 seeds after each and compare E1, E3 and the role diagnostic.

1. **Ilyra support follow:** skip allies that are retreating, and for objective and defensive roles do not follow an ally who is outside the circle leash (`relic.radius + 230`). Prediction: Ilyra's circle share on the objective role rises toward the other objective-role champions (about 30%+); her objective-role win rate moves toward her aggressive-role figure. Risk: allies outside the circle get less healing.
2. **Ranged fight leash:** for ranged champions on the objective role, keep the fight goal inside the circle edge (leash about `relic.radius - 20`) so that kiting and spacing happen inside the circle. Prediction: Sorrel's and Zephyra's fight-mode circle share rises. Risk: they take more damage; a smaller kite distance could make them easier to hit. Needs the E1 comparison.
3. **Nyriel retreat:** first add a second read-only diagnostic (retreat triggers, retreat duration, deaths during and after retreat) and then propose a change. I will not guess.

None of the above changes champion stats. Numeric changes to Auren and Dunmar (E1 +22 pp, E3 +17 to +19 pp) stay deferred until these AI changes have been measured, as you instructed.

## 4. Limits

- AI-vs-AI only, Warrior only, 280 matches. The mode shares are exact samples of the game's own state; the causal links in section 3 are predictions to be tested, not findings.
- A human playing Ilyra, Sorrel or Nyriel would position very differently from these scripts. Human playtesting is still required.
