# Game Design — Legends of the Eternal Realm: Chapter I, First Awakening

## 1. Pillars

1. **Objective over kills.** The Astral Relic decides the match. Eliminations create space and tempo; they never end it.
2. **Readable action.** Large telegraphs, short cooldowns, clear status indicators, three champions that feel different in seconds.
3. **Accessible and replayable.** Five-minute-or-less matches, touch-first controls, local progression, daily challenges.
4. **Original, fair and free.** No purchases, no accounts, cosmetics never change combat.

Inspiration: the broad structure of champion-based mobile arena games (role-based champions, objectives, ultimate
abilities). Nothing is copied — names, lore, abilities, art, UI and audio are original.

## 2. World

The Eternal Realm is seven worlds braided around the **Eternal Core**. The **First Fracture** cracked the Core; seven
factions now disagree about what to do with the spilling power. The **Hollow Court** — people emptied by the Fracture —
drains Relics (shards of the Core) in every realm.

| Realm | Faction (creed) | Status |
| --- | --- | --- |
| Dawnspire Reach | Dawn Vigil (seal and guard) | **Playable (Chapter I)** |
| Moonveil Marches | Moonveil Circle (hide it) | Future |
| Rootbound Wilds | Rootbound Wardens (let it heal) | Future |
| Cinderfall Expanse | Ember Concord (forge a weapon) | Future |
| Stormcrown Peaks | Tempest Conclave (study first) | Future |
| Stillwater Deep | Choir of Still Water (sing it to harmony) | Future |
| Ironhold Deeps | Ironhold Bastion (whoever holds it owns it) | Future |

Chapter I takes place at the **Observatory of First Light**: a shattered orrery whose frozen planets orbit a hovering
Astral Relic; golden fault lines (the Fracture) run through the floor; torn Dawn Vigil banners hang from the rim.
The player is a newly awakened champion fighting alongside two allies against three Hollow Court champions.

## 3. Mode: ASTRAL RELIC — Capture and Defend

* **Teams:** 3 v 3. Player + two AI allies (the other two champions) vs. three AI Hollow Court champions.
* **Arena:** 2200 × 1400 units, mirrored. Twelve pillars block movement and projectiles. A ward fountain at each end.
* **The circle:** radius 175 around the Relic.
* **Attunement:** each team has a 0–100 % meter.
  * Only your champions inside → your meter rises at **2.2 %/s** (+45 % per extra champion) and the opposing meter drains at 1.2× that rate.
  * Both teams inside → **contested**: nothing changes.
  * Nobody inside → both meters slowly decay (0.6 %/s).
* **Win:** reach 100 % (immediate). **Time-out (6:00):** higher attunement wins; ties break on champions defeated, then damage.
* **Defeat:** the Hollow Court reaches 100 % or wins the time-out. Forfeit counts as a defeat.
* **Death:** a defeated champion cannot capture or contest, respawns at its ward after 5 s (growing to 10 s over the match)
  with full health, half-reset cooldowns and 2 s of invulnerability. AI champions behave identically.
* **Wards:** heal friendly champions 15 % max health per second and burn intruders for 160 damage per second — a safe
  retreat and a deterrent against base-camping.

Why it works: a single champion can win alone if the circle is empty of enemies, but the faster three-champion capture
and the drain mechanic push teams to fight *for* the circle, retreat when hurt, and re-contest after respawns.

## 4. Combat

* Top-down, real-time. Movement speed differs per champion (205–265).
* **Basic attack:** held to repeat. Melee attacks hit a cone; ranged attacks fire projectiles.
* **Abilities:** three per champion plus an ultimate; all have cooldowns shown on the HUD with a numeric countdown.
* **Status effects:** stun (no action), root (no movement), slow (capped at 60 %), haste, damage reduction, shields,
  heal-over-time, stealth, empower, invulnerability. Shields absorb before health.
* **Knockback / dashes / blinks / channels** are supported; pillars stop projectiles, blinks and dashes.
* **Kill credit:** killing blow = kill; anyone who damaged the victim within 6 s gets an assist.
* **Feedback:** floating numbers, hit sparks, screen shake on heavy damage, ring effects for AoE, status pips above heads,
  low-health vignette, off-screen Relic pointer, minimap.

## 5. AI

Each AI champion has a **role**:

| Role | Behaviour |
| --- | --- |
| Objective | Lives in the circle at a personal slot, fights anything contesting it, leashed to the circle. |
| Aggressive | Hunts champions (the player first), kites with ranged kits, rushes the circle when the opposing team is near victory. |
| Defensive | Holds the near edge of the circle, intercepts intruders, steps in to capture when the circle is quiet. |

All roles: target scoring (distance, low health, "in the circle", the player), target stickiness, health-aware retreat
to the ward (with hysteresis), "desperate" mode when the enemy attunement passes 60 %, per-champion ability rules,
pillar avoidance and stuck-detection, difficulty-dependent reaction time and aim error, and the same cooldown/CC rules as
the player.

## 6. Progression (local only)

* **Player XP and level** (curve: 120 + 60·(level−1) XP per level, max 50).
* **Champion mastery** (rank 1–10).
* **Match history** (last 25), lifetime **statistics**.
* **12 achievements** and **3 deterministic daily challenges** (picked from a pool of 9 by the local date).
* **Cosmetics** (tint, footstep trail, profile title) unlocked by level, mastery or achievements. Purely visual.
* Versioned LocalStorage save with migration hooks, corruption backup and in-memory fallback.
* No fake leaderboards, no online accounts, no real-money purchases. Any future monetization must stay cosmetic-only.

## 7. Interface

Title · Champion select (live procedural portraits, difficulty) · Arena introduction · HUD (timer, kill score, two
attunement bars, relic status, minimap, health/shield, ability dials) · Pause · Verdict banner · Results (stats,
scoreboard, XP breakdown, unlocks) · Profile & rewards · Lore codex · How to play.

Controls: WASD + mouse + Q/E/F/R on desktop; floating joystick + attack button + ability buttons (tap = auto-aim,
drag = aim) on touch.

## 8. Audio

All procedural WebAudio: attack/hit/cast/ultimate/heal/shield/blink/death/respawn/countdown/relic/victory/defeat plus a
quiet ambient drone. Mutable from the title and pause screens; remembered in the save.

## 9. Roadmap

* Chapter II realms with new arenas (the arena object is data-driven) and objectives.
* Implement the four documented champions.
* More modes (e.g. escort, multi-point control), difficulty ladders, accessibility options (colour-blind palettes, aim assist levels).
* Optional local multiplayer or online play would require a backend and is explicitly out of scope for this release.
