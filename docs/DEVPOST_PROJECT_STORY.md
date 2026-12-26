# Legends of the Eternal Realm ⚔️

**An original browser-based fantasy action-strategy game built with JetBrains Air and Junie.**

[**Play the live game**](https://legends-of-the-eternal-realm-qyhy.onrender.com)

Legends of the Eternal Realm is a single-player 3-v-3 arena game. Choose one of seven champions, team up with two AI allies, and battle three AI opponents across seven distinct realms. The objective is to control the central **Astral Relic**: build attunement while holding the objective, interrupt the opposing team, and turn coordinated combat into victory.

**Hackathon:** Cloud9 x JetBrains: Sky’s The Limit 2026 — **Category 3: Event Mini Game**.

## At a glance

- **Format:** Single-player 3-v-3 arena match against AI.
- **Playable content:** Seven champions, seven realms, champion abilities and ultimates, realm-specific mechanics, guided tutorial, progression, and replay.
- **Match clock:** Six minutes.
- **Access:** Free in a modern browser; no account, installation, purchase, or download required.
- **Controls:** Keyboard and mouse on desktop; touch controls on tablets and phones.
- **Hosting:** Render Static Site.
- **Source:** [GitHub repository](https://github.com/u19725505-star/legends-of-the-eternal-realm).

## Game screenshots and architecture

### Software architecture

![Legends of the Eternal Realm software architecture](https://raw.githubusercontent.com/u19725505-star/legends-of-the-eternal-realm/main/docs/images/legends_eternal_realm_architecture.png)

### Main menu

![Legends of the Eternal Realm main menu](https://raw.githubusercontent.com/u19725505-star/legends-of-the-eternal-realm/main/docs/images/IMG_3039.jpg)

### Training briefing

![Legends of the Eternal Realm training briefing](https://raw.githubusercontent.com/u19725505-star/legends-of-the-eternal-realm/main/docs/images/IMG_3040.jpg)

### Tutorial movement

![Legends of the Eternal Realm tutorial movement](https://raw.githubusercontent.com/u19725505-star/legends-of-the-eternal-realm/main/docs/images/IMG_3041.jpg)

### Astral Relic objective tutorial

![Legends of the Eternal Realm Astral Relic objective tutorial](https://raw.githubusercontent.com/u19725505-star/legends-of-the-eternal-realm/main/docs/images/IMG_3042.jpg)

### Arena gameplay

![Legends of the Eternal Realm arena gameplay](https://raw.githubusercontent.com/u19725505-star/legends-of-the-eternal-realm/main/docs/images/IMG_3043.jpg)

## Judge walkthrough

1. Open the [live game](https://legends-of-the-eternal-realm-qyhy.onrender.com).
2. Choose a champion and realm. Optionally complete the guided tutorial.
3. Enter the arena, move, attack, use abilities, and cooperate with your AI allies.
4. Contest the central Astral Relic. Stand in its central area without an enemy contesting it to build attunement; an opposing team contest interrupts progress.
5. If the match clock expires, the team with higher attunement wins. Kills and damage are tie-breakers.
6. Review the result and replay.

The complete player loop is **Start → champion and realm selection → match → results → replay**.

## Why it fits Category 3: Event Mini Game

- **Clear objective:** One central Relic gives players an understandable goal from the start.
- **Short session format:** A six-minute match clock creates a defined play session.
- **Low-friction access:** Players can start in a browser without accounts, downloads, or installation.
- **Readable feedback:** The HUD communicates match time and objective progress; the results screen closes the loop.
- **Replay value:** Champion choices, realm mechanics, and difficulty create variation.
- **Flexible controls:** Keyboard/mouse and touch controls support desktop and mobile-class devices.

The game uses original characters, names, lore, procedural visuals, and synthesised audio. It does not recreate Riot characters or use Riot assets.

## Technology and architecture

The game is a static browser application built with **HTML5, CSS3, JavaScript ES modules, Canvas 2D, and Web Audio**. It has no game backend, no runtime package dependencies, and no bundler. Player progress is stored locally in the browser.

The architecture separates data, simulation, rendering, and interface responsibilities:

- **Core:** shared utilities, seeded random number generation, local storage, input handling, and audio.
- **Data:** champion definitions, realm layouts and mechanics, lore, tutorial steps, and progression definitions.
- **Game simulation:** arena geometry, combat, abilities, AI decisions, realm mechanics, and match/Relic rules.
- **Systems:** XP, mastery, achievements, challenges, cosmetics, match history, and codex progression.
- **Rendering:** camera, arena, champion and realm art, HUD, minimap, particles, and effects.
- **UI and orchestration:** screens, selection, tutorial, match lifecycle, pause, settings, and results.

The simulation is designed to run independently of the DOM and Canvas. A fixed 60 Hz simulation step processes player and AI intent, movement, abilities, collisions, projectiles, zones, realm mechanics, Relic state, and match-end conditions. Seeded randomness supports repeatable simulations and debugging.

### Hosting and deployment

The public release is hosted on **Render as a Static Site**. Render serves the browser application; gameplay does not depend on a live game server. The repository includes a Render Blueprint and a GitHub Actions workflow for automated checks and live-site asset verification. GitHub is the source repository; Render is the player-facing deployment.

## AI-assisted development: JetBrains Air and Junie

- **JetBrains Air** provided the agentic development environment.
- **Junie** assisted with implementation, defect investigation, tests, simulation tooling, and technical documentation.
- **Human direction and review** remained central: changes were evaluated, diffs and test results reviewed, and the live release manually played.

Examples of engineering work preserved in the repository:

- [Gameplay balance and Astral Relic pacing](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/e29a3369fb3ff0dddeb4da55cd53c1c98aac77de) — simulation tooling, AI-vs-AI experiments, gameplay adjustments, and tests.
- [Champion-screen resilience fix](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/bf5d462944a19762726b8299bb3f5f04bb9aee8b) — failure handling and a regression test.
- [Render hosting and deployment work](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/0e05cf226ef45ec91c9fe4ee5bd24bd327b29e58) — hosting configuration and deployment checks.

AI-generated suggestions were treated as proposed work, not proof of correctness. Changes were reviewed and tested. AI-vs-AI simulations help explore repeatable scenarios, but do not establish human balance or fun.

## Testing and verification

The repository's **137 automated tests** cover combat, champions, AI, realms, Relic logic, match outcomes, progression, save migration and recovery, tutorial flow, static consistency, and simulated UI behaviour. Separate tools support AI-vs-AI balance simulations, headless browser flows, screenshots, and live-site asset checks.

Run locally:

```bash
npm ci
npm run check
npm test
npm run start
```

For judges, the simplest way to experience the project is the [public live game](https://legends-of-the-eternal-realm-qyhy.onrender.com).

## Judging criteria

| Criterion | Project evidence |
| --- | --- |
| **Technological implementation** | Modular JavaScript architecture, Canvas rendering, Web Audio, AI systems, automated tests, and documented JetBrains Air/Junie workflow. |
| **Design** | Title screen, champion and realm selection, tutorial, match HUD, pause, results, settings, local saves, and replay. |
| **Potential impact** | A free, browser-accessible activity designed for event and community play, with no account or installation barrier. |
| **Quality of the idea** | An original fantasy 3-v-3 objective game combining champion roles, AI teammates and opponents, and realm-specific mechanics. |
| **Presentation** | A live playable release, visual documentation, architecture diagram, and a direct walkthrough path through the game. |

## Scope and known limitations

This release is a **single-player game against AI**, not online multiplayer. It does not currently include a shared event leaderboard, and GRID data is not used (it is optional for this category). Broader human playtesting is still needed. Automated tests and simulations do not replace human, physical-device, or accessibility testing.

## Project links

- **Play the game:** https://legends-of-the-eternal-realm-qyhy.onrender.com
- **Source code:** https://github.com/u19725505-star/legends-of-the-eternal-realm
- **Technical architecture:** https://github.com/u19725505-star/legends-of-the-eternal-realm/blob/main/docs/TECHNICAL_ARCHITECTURE.md
- **MIT licence:** https://github.com/u19725505-star/legends-of-the-eternal-realm/blob/main/LICENSE
