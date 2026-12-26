# Legends of the Eternal Realm

**An original browser-based fantasy action-strategy game built with JetBrains Air and Junie.**

A player chooses a champion and joins two AI allies in a 3-v-3 battle against three AI opponents. Teams fight to control the central Astral Relic across seven playable champions and seven distinct realms.

## Game screenshots and architecture

These images are stored in this repository. The public raw-image URLs below can be embedded in Devpost's Project Story using standard Markdown image syntax.

### Architecture diagram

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

**Devpost tip:** paste the image Markdown itself into the Project Story editor, or upload the six original image files separately in Devpost's Image Gallery. A plain link to a GitHub `blob` page is not an image embed.

## Judge links

- **Play the game:** https://legends-of-the-eternal-realm-qyhy.onrender.com
- **Source code:** [View source repository](https://github.com/u19725505-star/legends-of-the-eternal-realm)
- **Hackathon entry:** Cloud9 x JetBrains: Sky's The Limit 2026 — **Category 3: Event Mini Game**
- **AI workflow case study:** [How JetBrains Air and Junie were used](#ai-powered-development-workflow)

## What judges can play

The game is a single-player 3-v-3 arena match against AI teammates and opponents. Players choose a champion and realm, with an optional guided tutorial before entering the six-minute match.

The objective is to control the central Astral Relic. Stand in the central circle without an enemy contesting it to build attunement; contesting teams interrupt progress. If the timer expires, the higher attunement wins, with kills and damage as tie-breakers.

The complete player loop is:

**Start → choose champion and realm → play → victory/defeat and results → replay.**

## Judge walkthrough

1. Open the [live game](https://legends-of-the-eternal-realm-qyhy.onrender.com).
2. Choose a champion and realm, and optionally complete the guided tutorial.
3. Enter the match, move, attack, use abilities, cooperate with AI allies, and contest the Astral Relic.
4. Review the result and replay.

The game supports keyboard and mouse on desktop and touch controls on tablets and phones. No account, installation, purchase, or game download is required. Player progress is stored locally in the browser.

## Category 3 fit

This project is designed as an immediately accessible fan activity for a Cloud9 or JetBrains event:

- **Clear objective:** capture and defend one central Relic; the HUD communicates the timer and objective progress.
- **Complete loop:** players reach a result screen and can start another match.
- **Replay value:** champion choices, realm mechanics, and difficulty provide variation between sessions.
- **Original presentation:** the game uses original characters, names, lore, procedural visuals, and synthesised audio; it does not recreate Riot characters or use Riot assets.

The standard match uses a six-minute game clock. The project does not currently include a shared event leaderboard or online multiplayer. GRID data is optional for Category 3 and is not used.

## Judging criteria and implementation evidence

The official rules give equal weight to these five criteria:

| Criterion | Evidence in this project |
| --- | --- |
| **Technological implementation** | JetBrains Air and Junie were used in development. The game has modular JavaScript systems for combat, abilities, AI, arenas, rendering, input, audio, and progression, plus automated tests. |
| **Design** | A complete browser game experience: title screen, selection, tutorial, match HUD, pause, results, settings, local saves, and replay. |
| **Potential impact** | A free, browser-accessible fan activity with a short-start path intended for event-booth play; no account or installation is needed. |
| **Quality of the idea** | An original fantasy 3-v-3 objective game combining champion roles, AI teammates and opponents, and realm-specific mechanics. |
| **Presentation** | The live demo and walkthrough above provide a direct route through the working game. The required public video should show this complete loop in under three minutes. |

## AI-powered development workflow

**Direct case-study URL:** [Open the AI-powered development workflow case study](https://github.com/u19725505-star/legends-of-the-eternal-realm#ai-powered-development-workflow)

- **JetBrains Air** provided the agentic development environment.
- **Junie** assisted with implementation, defect investigation, tests, simulation tooling, and technical documentation.
- **Human review** directed the work, evaluated diffs and test results, selected changes, and manually played the live release.

Examples preserved in the repository:

- [Gameplay balance and Astral Relic pacing](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/e29a3369fb3ff0dddeb4da55cd53c1c98aac77de) — simulation harness, AI-vs-AI experiments, gameplay adjustments, and tests.
- [Champion-screen resilience fix](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/bf5d462944a19762726b8299bb3f5f04bb9aee8b) — failure handling and a regression test.
- [Render hosting and deployment work](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/0e05cf226ef45ec91c9fe4ee5bd24bd327b29e58) — hosting configuration and deployment checks.

The workflow treated agent output as proposed work to review and test, not as proof that a change was correct. AI-vs-AI simulations are useful engineering evidence, but they do not establish human balance or fun.

## Technical overview

- **Runtime:** HTML, CSS, JavaScript ES modules, Canvas 2D, and Web Audio.
- **Game systems:** `js/game/` contains match, combat, ability, AI, arena, and realm logic.
- **Data:** `js/data/` contains champion, realm, lore, tutorial, and progression definitions.
- **UI and rendering:** `js/ui/` and `js/render/` provide the screens, HUD, procedural visuals, and effects.
- **Hosting:** Render Static Site serves the built browser application. Gameplay and saves do not require a runtime game server.

## Verification and limitations

The repository includes automated checks for core gameplay systems, progression, persistence, and tutorial behaviour.

**Run the game locally in GitHub Codespaces:**

```bash
npm run start
```

Then open the **Ports** tab in Codespaces, find port **8080**, and select **Open in Browser**. Codespaces will provide a forwarded URL for the running preview.

**Important:** `http://localhost:8080` works only from the same computer or development container running the server. It is not the public game URL and will not open the Codespaces server when typed directly into Safari on your iPad.

To run the automated checks, use:

```bash
npm ci
npm run check
npm test
```

The game has no runtime package dependencies; the test suite uses development dependencies. For judges and anyone outside your development environment, use the [public Render game](https://legends-of-the-eternal-realm-qyhy.onrender.com).

Known limitations: this is a single-player game against AI, not online multiplayer; there is no shared event leaderboard; and broader human playtesting is still needed. Automated tests and AI-vs-AI simulations do not replace human testing.

## Devpost submission

The complete, copy-ready Devpost Project Story (including all six image embeds and the architecture diagram) is maintained in [`docs/DEVPOST_PROJECT_STORY.md`](docs/DEVPOST_PROJECT_STORY.md). Use that file's contents in the existing Devpost project's **Project Story** field.

## Licence

MIT — see [LICENSE](LICENSE).
