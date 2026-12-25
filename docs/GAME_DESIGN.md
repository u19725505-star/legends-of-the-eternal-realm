# Game Design — Legends of the Eternal Realm: First Awakening (Complete Edition)

## Pillars

1. **The Relic decides the match.** Kills never end a match; they only clear the circle and buy time.
2. **Seven champions, seven roles.** Every champion changes how the same objective is fought over.
3. **Seven realms, seven rules.** Each realm adds one readable hazard or terrain rule on top of the same engine.
4. **Readable combat.** Every dangerous effect is telegraphed; cooldowns, shields and statuses are always visible.
5. **Honest progression.** Local only, no accounts, no purchases; cosmetics never touch combat.

## Mode: Astral Relic — Capture and Defend (3 v 3)

- You and two AI allies (Dawnbound) face three hollowed AI champions (the Hollow Court).
- The Relic circle sits at the arena centre. A team with living champions inside and **no enemy inside** attunes the Relic
  (2.2 %/s for one champion, +45 % per additional champion) while the other team's attunement drains faster (×1.2).
- Both teams inside = **contested**; nothing changes. An empty circle slowly decays attunement (0.6 %/s).
- **100 % wins immediately.** At 6:00 the higher attunement wins; ties fall back to kills, then damage.
- Dead champions cannot capture. They respawn at their ward after 5–10 s with 2 s of invulnerability.
- Ward fountains heal friends (15 %/s) and burn intruders (160 dps).
- Difficulty: **Initiate** (slow reactions, 80 % damage), **Warrior** (balanced), **Legend** (fast, 112 % damage and health). XP scales 0.8× / 1× / 1.3×.

## The seven realms

Every arena is symmetric (mirror or 180° rotation) so neither side has an advantage. Layouts are data in `js/data/realms.js`.

| Realm | Arena | Visual identity | Signature mechanic |
| --- | --- | --- | --- |
| **Dawnspire Reach** | Observatory of First Light | Golden orrery platform in a violet star-field, frozen planets, glowing fault lines, torn banners | **Sunburst Pulse** — every 40 s (first at 30 s) the Relic flares after a warning ring and hurls every champion out of the circle. Leaders must re-take the ground. |
| **Moonveil Marches** | The Silvermere Glade | Round glade of blue-violet moss under a huge pale moon, mist banks, rune-carved standing stones | **Moonmist** — champions in mist banks are cloaked from enemies until they attack or cast; the AI cannot target them from afar. |
| **Rootbound Wilds** | The Heartwood Grove | Mossy floor, giant roots and tree trunks, thorn thickets, glowing bloom pads, drifting spores | **Overgrowth** — brambles slow everyone 30 %; blooms beside the Relic heal 4 % max HP/s. |
| **Cinderfall Expanse** | The Emberforge Causeway | Basalt hex plates with glowing cracks, bubbling lava pools, obsidian shards, falling ash | **Molten Pools** — lava deals 48 dps to anyone inside, gives no kill credit, and AI steers around it. |
| **Stormcrown Peaks** | The Thunderspire Crown | Compact storm-glass island in a thundercloud sea, crystal spires, conduit lines to the Relic | **Lightning Storm** — a strike every ~5 s, shown by a ring for 1.3 s, then 85 damage + 0.7 s stun to **everyone** inside (both teams). |
| **Stillwater Deep** | The Hymn Reef | Sunken amphitheatre, coral, light shafts, caustics, flowing current arrows | **Tidal Currents** — two swirls circulate champions around the reef; straight tide-streams drag along the flanks. |
| **Ironhold Deeps** | The Hearthforge Foundry | Riveted iron plates, grate vents, anvil columns, heat seams, sparks and steam | **Forge Vents** — four vents erupt every 9 s after a 1.5 s warning: 70 damage and a strong knock-back. Dense walls make fights close. |

All realms are open from the start; nothing is locked. Each realm has a lore chronicle (revealed in the Lore Codex after the first
visit), environmental storytelling lines shown on the intro screen, its own ambient soundscape and a home champion/faction.

## The seven champions

See `docs/CHAMPION_ROSTER.md` for stats and kits. Roles: Guardian, Assassin, Warden, Ranged Damage, Elemental Mage, Support
and Heavy Frontline. Team composition is random for allies and enemies (the player's pick is fixed), so each match mixes roles.

## Crowd control and statuses

Stun (no moving/acting), Root (no moving), Slow (capped at 60 %), Haste, Stealth, Damage reduction, Shields (absorb first),
Invulnerable, Empower, Burn (damage over time), Chilled / Shocked (combo marks for Zephyra), Tempered Plate stacks (Dunmar).
Knock-backs and pulls move units but never through arena walls; leaps pass over pillars.

## AI

Three roles — **objective** (lives in the circle), **aggressive** (hunts the player, rushes the Relic when the other team is
close to winning) and **defensive** (guards the near edge, intercepts, captures when quiet). Target scoring favours intruders in the
circle, low-health enemies and focus fire; AI retreats to its ward when hurt (role-specific thresholds), steers around pillars and
lava, dodges telegraphed area attacks (Warrior/Legend), reacts at a difficulty-dependent reaction time and obeys the same cooldowns
and crowd control as the player. Support AI follows and heals hurt allies.

## Progression (local, versioned LocalStorage)

- Player profile, XP and levels; XP from participation, victory, kills, assists, Relic attunement, damage/support and difficulty.
- Champion mastery for all seven champions.
- 17 achievements (e.g. Attuned, Flawless, Sevenfold Oath, Realm Walker, Master of the Seven, Not Today).
- 10 daily challenges in the pool, three picked per local day.
- Cosmetics (champion tints, footstep trails, profile titles) unlocked by level, mastery or achievements — **visual only**.
- Match history (last 25, with realm), statistics, per-realm record (matches, wins, best attunement), Lore Codex discovery.
- Settings: master/effects/ambience volume, mute, visual-effects quality (Auto/High/Low), screen shake, default difficulty,
  save export/import, backup restore, reset.

## Tutorial

A guided seven-step training match (Dawnspire Reach, Auren, Initiate difficulty): move → find the Relic → attune it → attack →
use an ability → use the ultimate → finish. Hints have keyboard and touch wording. It is suggested to new players and can be
replayed from the title or the Controls & Rules screen.

## Monetisation

None. Free, no ads, no purchases, no accounts. If ever considered, it must be cosmetic-only.

## Future

Further chapters (new factions/realms), extra champions (see "Adding an eighth champion" in the roster doc), more modes
(escort, king-of-the-hill variations), gamepad support, optional hot-seat co-op. Real online multiplayer would require a backend and is
not planned.
