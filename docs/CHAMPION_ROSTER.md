# Champion Roster

Seven original champions are designed for the Eternal Realm. **Three are playable in Chapter I.** The other four are
documented designs only; the game shows them as "Awakening soon" and they cannot be selected.

Every playable champion has: a basic attack, three abilities, an ultimate, health/combat statistics, cooldowns,
movement characteristics and a distinct combat identity. All numbers live in `js/data/champions.js`; ability
behaviour lives in `js/game/abilities.js`.

---

## Playable

### 1. Auren — Dawnwarden (Guardian) · Dawn Vigil

*"The sun does not kneel."* Last captain of the Dawnspire garrison. Believes the Core must be sealed and guarded.

| Stat | Value |
| --- | --- |
| Health | 1150 (regen 5/s out of combat) |
| Move speed | 205 (slow, sturdy) |
| Body radius | 21 |
| Basic: Dawnblade Strike | Melee cone, 46 dmg, 0.68 s, range 82 |

| Slot | Ability | CD | Effect |
| --- | --- | --- | --- |
| A1 | Aegis of Morning | 11 s | Shield self (200) and allies within 230 (140) for 4 s |
| A2 | Shield Bash | 8 s | 230-unit charge; 65 damage and 0.9 s stun to everyone hit |
| A3 | Sunbrand Pulse | 9 s | Ring (r 175): 70 damage, knock-back, 35 % slow for 2 s |
| Ultimate | Daybreak Bastion | 55 s | 6 s: 50 % damage reduction, cleanse + shield 200, allies in 320 get 25 % DR and a 120 shield, 45 dps sunfire aura |

**Identity:** anvil of the Relic circle — shields allies, stuns on contact, low damage but enormous staying power.

### 2. Nyriel — Moonlit Edge (Assassin) · Moonveil Circle

*"Silver is quieter than steel."* Courier of the Moonveil Circle who walks the seams between realms.

| Stat | Value |
| --- | --- |
| Health | 780 (regen 3/s) |
| Move speed | 265 (fastest) |
| Body radius | 17 |
| Basic: Crescent Dagger | Melee cone, 36 dmg, 0.42 s, range 62 |

| Slot | Ability | CD | Effect |
| --- | --- | --- | --- |
| A1 | Crescent Throw | 5 s | Piercing moonblade (560 range): 85 damage, 35 % slow for 1.6 s |
| A2 | Lunar Step | 7 s | Blink up to 300 (stops at pillars); next basic within 4 s deals +60 % |
| A3 | Veil of Shadows | 12 s | 2.5 s stealth (enemies lose sight beyond 170 units) and +30 % speed; breaks when she deals damage |
| Ultimate | Eclipse Barrage | 55 s | Teleport to the enemy champion nearest your aim (≤ 560) and strike six times in 1.2 s (58 each, radius 130) while untouchable. Not cast (no cooldown spent) if nobody is in reach |

**Identity:** glass-cannon duellist that bursts a target and vanishes.

### 3. Thorne — Rootbound Keeper (Warden) · Rootbound Wardens

*"The forest remembers what stone forgets."* Tends the last living grove of Dawnspire Reach; believes the Core can be healed.

| Stat | Value |
| --- | --- |
| Health | 940 (regen 6/s) |
| Move speed | 220 |
| Body radius | 20 |
| Basic: Thorn Bolt | Ranged projectile, 33 dmg, 0.74 s, range 400, speed 640 |

| Slot | Ability | CD | Effect |
| --- | --- | --- | --- |
| A1 | Entangling Roots | 9 s | Telegraphed circle (r 115, ≤ 480 away); after 0.65 s: 45 damage + 1.6 s root |
| A2 | Verdant Mending | 12 s | Heal 80 now + 18 hp/s for 4 s to self and allies within 250 |
| A3 | Briarfield | 11 s | 5 s thicket (r 150, ≤ 420 away): 45 % slow, 22 dps |
| Ultimate | Heart of the Grove | 65 s | 6 s grove (r 300): 1 s root on cast, allies +45 hp/s, enemies 40 % slow and 30 dps |

**Identity:** battlefield controller and healer — turns the Relic circle into a garden of thorns.

---

## Designed, not yet playable (future chapters)

These designs are intentionally *not* wired into the game. Adding one means: a data entry in `champions.js`, ability
implementations in `abilities.js`, AI rules in `ai.js`, a drawing routine in `render/champion-art.js`, and tests.

### 4. Sorrel Vance — Cinder Marksman (Ranged Damage) · Ember Concord
Scorched-earth sharpshooter who forges arrows from the embers of a broken realm.
Planned kit: long-range piercing shot (basic), smouldering trap, fire-dash retreat, and the ultimate **Pyre Salvo** that
rains arrows over a huge area. Fragile (~720 HP), the highest sustained range damage in the roster.

### 5. Zephyra Voss — Stormbinder (Elemental Mage) · Tempest Conclave
Scholar who braids lightning, frost and flame; each element primes the next.
Planned kit: elemental combo system (chill → shock → ignite), chain lightning, ice lattice, and the ultimate
**Tempest Crown** storm cell. Burst + area control, low mobility.

### 6. Ilyra — Tidesinger (Support) · Choir of Still Water
Hymn-weaver who keeps allies afloat with tidal shields and a slowing song.
Planned kit: tether-heal, riptide pull, shield wave, and the ultimate **Choir of the Deep**, which revives a fallen ally
in place. Strongest sustain, weakest personal damage.

### 7. Dunmar Holdfast — Hearthforged Colossus (Heavy Frontline) · Ironhold Bastion
Walking fortress of forge-iron who turns every blow he takes into momentum.
Planned kit: armour-stacking passive, ground-slam shockwave, grapple chain, and the ultimate **Anvil Descent**
leap-slam. Highest health (~1500), slowest movement.

---

## Balance notes (first release)

* Roles form a triangle: Auren holds, Nyriel punishes squishies, Thorne controls and sustains.
* Enemy "Hollowed" versions use the same kits (shown with Hollow Court names and a crimson palette).
* Difficulty only changes the *enemy* team's reaction time, aim error, damage and health multipliers — never the
  player's champion.
* Cosmetic tints and trails have no effect on stats (verified by a unit test).
