# Champion Roster

All seven champions are playable in the complete First Awakening release. Each has stats, a basic attack, three abilities,
an ultimate, original procedural art with attack/cast animations, AI logic and a place in the Lore Codex. Numbers below are
read from `js/data/champions.js`; behaviour lives in `js/game/abilities.js`, AI rules in `js/game/ai.js`, art in
`js/render/champion-art.js`.

| # | Champion | Title | Role | Faction (realm) | HP | Speed | Basic attack |
| - | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Auren** | Dawnwarden | Guardian | Dawn Vigil (Dawnspire Reach) | 1000 | 205 | Dawnblade Strike — melee cone, 46 dmg |
| 2 | **Nyriel** | Moonlit Edge | Assassin | Moonveil Circle (Moonveil Marches) | 860 | 265 | Crescent Dagger — fast melee, 41 dmg |
| 3 | **Thorne** | Rootbound Keeper | Warden | Rootbound Wardens (Rootbound Wilds) | 940 | 220 | Thorn Bolt — ranged, 33 dmg |
| 4 | **Sorrel Vance** | Cinder Marksman | Ranged Damage | Ember Concord (Cinderfall Expanse) | 790 | 220 | Ember Shot — long-range bolt, 40 dmg + burn |
| 5 | **Zephyra Voss** | Stormbinder | Elemental Mage | Tempest Conclave (Stormcrown Peaks) | 760 | 210 | Arc Bolt — ranged orb, 34 dmg |
| 6 | **Ilyra** | Tidesinger | Support | Choir of Still Water (Stillwater Deep) | 820 | 215 | Tidal Lance — 28 dmg to enemies, heals an injured ally it strikes (+26) |
| 7 | **Dunmar Holdfast** | Hearthforged Colossus | Heavy Frontline | Ironhold Bastion (Ironhold Deeps) | 1180 | 190 | Forgehammer — heavy melee, 58 dmg |

## Abilities

| Champion | Ability 1 (Q) | Ability 2 (E) | Ability 3 (F) | Ultimate (R) |
| --- | --- | --- | --- | --- |
| Auren | **Aegis of Morning** (11s) shields self + nearby allies | **Shield Bash** (8s) charge that damages and stuns | **Sunbrand Pulse** (9s) damaging knock-back slow ring | **Daybreak Bastion** (55s) 6s of heavy damage reduction, cleanse, ally shields and a scorching aura |
| Nyriel | **Crescent Throw** (4.5s) piercing, slowing blade | **Lunar Step** (7s) blink; next attack +60% | **Veil of Shadows** (12s) stealth + haste | **Eclipse Barrage** (55s) teleport to the nearest enemy and six untouchable strikes |
| Thorne | **Entangling Roots** (9s) delayed root burst | **Verdant Mending** (12s) heal + heal-over-time | **Briarfield** (11s) slowing, damaging thicket | **Heart of the Grove** (65s) regenerating aura that roots, slows and scourges enemies |
| Sorrel | **Piercing Cinderbolt** (6s) long piercing arrow + burn | **Smouldering Snare** (9s) hidden trap: root 1.5s, damage, burn | **Flare Dash** (8s) dash leaving flame, +25% speed | **Pyre Salvo** (55s) telegraphed barrage, then scorched/slowed ground |
| Zephyra | **Rime Lattice** (8s) delayed frost: damage, slow, *Chilled* | **Chain Lightning** (7s) up to 3 targets; +50% vs Chilled; applies *Shocked* | **Cinder Burst** (9s) delayed fireball; +50% vs Shocked; ignites | **Tempest Crown** (65s) storm cell: stun on arrival, then slow + electrocute for 5s |
| Ilyra | **Lifetide Verse** (8s) heal an ally + heal-over-time | **Riptide Pull** (10s) damages, drags the first enemy to her, slows | **Shield Wave** (12s) shields and speeds allies, shoves enemies | **Choir of the Deep** (70s) **revives** the fallen ally nearest to respawning on the spot, plus a 5.5s healing hymn |
| Dunmar | **Anvil Slam** (9s) damage, stun, slow ring | **Grapple Chain** (10s) hooks and yanks an enemy to him, stuns briefly | **Forgeheart Bulwark** (12s) 35% damage reduction, 150 shield, speed | **Anvil Descent** (60s) untouchable leap over obstacles, landing slam: damage + 1.1s stun |

**Passive — Dunmar, Tempered Plate:** every hit he takes adds a stack (max 5, 5s duration) of 4% damage reduction. Stacks are
visible as glowing armour plates in his art and as chevrons beside his health bar.

## Combat identities in one line

- **Auren** holds the Relic like an anvil: shields, stuns, enormous staying power, low damage.
- **Nyriel** blinks in, bursts one target and vanishes; fragile, punishes mistakes.
- **Thorne** controls ground with roots and thorns and keeps allies alive with mending.
- **Sorrel** has the longest reach and the highest sustained damage, but dies when caught.
- **Zephyra** rewards ordered casting: chill → shock → burn for amplified damage.
- **Ilyra** keeps a team alive, pulls enemies out of position and can undo a death.
- **Dunmar** is the tankiest: grows tougher while being hit and drags the fight to himself.

## Interactions verified by tests

Shield-before-health ordering, damage reduction (including Tempered Plate), healing caps, stun vs. root semantics,
burn/chill/shock statuses and their combos, pulls and knock-backs, invulnerable leaps, traps that ignore allies,
revival and respawn timing, cooldowns and cooldown-blocked casts — see `tests/champions.test.mjs`, `tests/game.test.mjs`.

## AI behaviour per champion

All champions are driven by the shared role/target/steering AI plus champion-specific rules (`ABILITY_AI` in `js/game/ai.js`):
Auren shields when allies are near and bashes approachers; Nyriel snipes with Crescent, blinks to close, vanishes to escape;
Thorne mends the hurt first and roots/briars the nearest enemy; Sorrel kites, drops traps on melee threats, dashes away
and salvoes clusters; Zephyra follows the Chill → Shock → Burn order; Ilyra follows hurt allies, heals the lowest, pulls
intruders out of the circle and revives fallen allies; Dunmar slams adjacent groups, chains targets in range and leaps onto
clusters or Relic intruders. `tests/champions.test.mjs` asserts every champion's AI moves, uses abilities and contributes
(damage or healing), and that over long simulations every ability slot of every champion is cast.

## Balance (simulation only)

Latest paired Warrior run (2,408 AI-vs-AI matches, adjusted win rate, about ±3.3 points): Thorne 57%, Dunmar 56%, Auren 54%,
Ilyra 50%, Sorrel 47%, Zephyra 43%, Nyriel 43%. This is **simulation data with AI players only**; no human playtesting has been
done, and the AI role a champion is given (objective, aggressive, defensive) changes its result a lot. Full tables and every kept
or rejected experiment: `docs/reports/step3b-balance-changes.md`.

## Adding an eighth champion

1. Add an entry to `js/data/champions.js` (stats, basic, four abilities with unique ids).
2. Implement each ability id in `js/game/abilities.js`.
3. Add an `ABILITY_AI` rule in `js/game/ai.js`.
4. Add a drawing function to `CHAMPION_DRAWERS` in `js/render/champion-art.js`.
5. The data-integrity tests fail until every ability has an implementation.
