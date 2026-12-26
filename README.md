# Legends of the Eternal Realm
### Chapter I: First Awakening — Complete Edition

An original fantasy action-strategy game for the browser. Choose one of **seven champions**, enter one of **seven realms**, and fight a 3-v-3 battle for the **Astral Relic**. Built with HTML5 Canvas 2D and plain JavaScript ES modules.

## Play the game

**Live game:** https://legends-of-the-eternal-realm-qyhy.onrender.com

The game is published on Render. This is the official player-facing address.

> All characters, lore, procedural artwork, synthesised sound and interfaces are original. The game takes broad inspiration from champion-based action games without copying their characters, art or assets.

## Story

The Eternal Realm is seven worlds braided around a single heart of light: the **Eternal Core**. The **First Fracture** cracked it, the realms drifted, and seven factions now quarrel over what to do with the power spilling out: seal it (Dawn Vigil), hide it (Moonveil Circle), let it heal the world (Rootbound Wardens), forge it into a weapon (Ember Concord), study it (Tempest Conclave), sing it back to harmony (Choir of Still Water) or simply hold it (Ironhold Bastion). Shards of the Core — **Astral Relics** — hover in every realm, and the **Hollow Court**, those emptied by the Fracture, drains them dry. You are a newly awakened champion.

## Gameplay

- **Astral Relic — Capture and Defend (3 v 3):** you and two AI allies face three AI champions.
- Stand in the Relic circle with no enemy inside to attune it; reach **100%** to win. If both teams are inside, the Relic is contested. At 6:00, the higher attunement wins; ties are broken by kills, then damage.
- Opponents use the same cooldowns and crowd control as you. They take objective, aggressive and defensive roles, retreat when hurt, avoid hazards and dodge telegraphed attacks.
- Three difficulties: Initiate, Warrior and Legend.
- A guided tutorial teaches movement, the Relic, attacks, abilities and the ultimate.

## Seven playable champions

| Champion | Role | Identity |
| --- | --- | --- |
| **Auren — Dawnwarden** | Guardian | Shields, stuns, holds the Relic |
| **Nyriel — Moonlit Edge** | Assassin | Blink, burst, vanish |
| **Thorne — Rootbound Keeper** | Warden | Roots, thorns, healing |
| **Sorrel Vance — Cinder Marksman** | Ranged Damage | Long reach, burn, traps, Pyre Salvo |
| **Zephyra Voss — Stormbinder** | Elemental Mage | Chill → Shock → Burn combos, storm ultimate |
| **Ilyra — Tidesinger** | Support | Heals, pulls, shields, revives a fallen ally |
| **Dunmar Holdfast — Hearthforged Colossus** | Heavy Frontline | Tempered Plate armour, grapple, leap-slam |

Full kits: [Champion roster](docs/CHAMPION_ROSTER.md).

## Seven playable realms

| Realm | Signature mechanic |
| --- | --- |
| Dawnspire Reach | Sunburst Pulse — the Relic periodically hurls everyone out of the circle |
| Moonveil Marches | Moonmist — mist banks cloak champions until they attack |
| Rootbound Wilds | Overgrowth — slowing brambles and healing blooms |
| Cinderfall Expanse | Molten Pools — lava burns and cuts the lanes |
| Stormcrown Peaks | Lightning Storm — telegraphed strikes stun both teams |
| Stillwater Deep | Tidal Currents — swirls and streams carry champions |
| Ironhold Deeps | Forge Vents — telegraphed eruptions with knock-back and dense walls |

Design details: [Game design](docs/GAME_DESIGN.md).

## Controls

| Action | Desktop | Touch (iPad / phone) |
| --- | --- | --- |
| Move | W A S D / arrow keys | Drag on the left side (floating joystick) |
| Aim | Mouse | Auto-aim at nearest enemy; drag from a button to aim manually |
| Basic attack | Left click / Space (hold) | Hold the attack button |
| Abilities | Q E F (or 1 2 3) | Tap the ability buttons |
| Ultimate | R (or 4) | Glowing top button |
| Pause | Esc / P | Pause button; leaving the tab also auto-pauses |

Landscape is recommended on phones and tablets.

## Features

- Title screen, realm select with live previews, champion select with ability descriptions, realm introductions and loading tips.
- Match HUD with health, shields, status effects, cooldowns, objective bars, timer, score, minimap, relic pointer, announcer and respawn timer.
- Pause menu, victory and defeat presentation, results scoreboard and XP breakdown.
- Local progression: profile, XP and levels, mastery for all seven champions, achievements, daily challenges, cosmetic tints/trails/titles, match history, realm records and Lore Codex.
- Settings for audio, visual-effects quality, screen shake, default difficulty, save export/import, backup restore and reset.
- Save migration and recovery from corrupt data.
- Procedural art and effects, synthesised audio with distinct ambience per realm, and responsive desktop/tablet/phone layouts.

## Technical architecture

Pure-simulation `game/` modules, data-driven `data/` modules, Canvas 2D `render/`, DOM-based `ui/`, `core/` input/audio/storage modules and `main.js` wiring. See [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md).

## Hosting and deployment

The live game is hosted as a **Render Static Site**. Render publishes the game files from the production source branch after the automated test check passes. There is no game backend and no runtime service dependency.

The public release address is:

**https://legends-of-the-eternal-realm-qyhy.onrender.com**

Saved progress is stored locally in the player's browser for this web address.

## Quality checks

- Automated suite: **137 tests** covering combat, champions, realms, AI, Relic capture/contest/drain, win/loss, respawn, progression, save migration, tutorial, static consistency and simulated browser UI flow.
- Automated headless Chromium run: **56 of 56 checks passed** on the audited build, including realm navigation, pause/resume, forfeit, a complete match, saved progress after reload and phone/tablet touch viewports.
- Release audits cover malformed saves, invalid aim values, keyboard navigation, focus management, accessible names, core text contrast and mobile audio recovery.
- These automated checks do not replace testing with physical devices, real screen readers or human multiplayer/balance feedback. Real iPad Safari, other mobile devices and assistive technologies have not all been independently verified.

## Known limitations

- Single-player only; no online play, accounts or online leaderboards.
- Balance has been evaluated with AI-vs-AI simulations and still needs broader human playtesting.
- Very old browsers without ES modules or Canvas 2D are unsupported.
- Touch auto-aim for point abilities targets the nearest enemy; drag-to-aim allows precise placement.
- Audio is synthesised and intentionally simple; there is no music score or gamepad support.

## Roadmap

Further chapters and factions, additional champions and modes, gamepad support, a music score, expanded accessibility options and real-device tuning.

## Credits and licence

Design, code and procedural art: original. MIT licence — see [LICENSE](LICENSE).
