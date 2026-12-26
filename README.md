# Legends of the Eternal Realm ⚔️

**An original browser-based fantasy action-strategy game built with JetBrains Air and Junie.**


[![YouTube Demo](https://img.shields.io/badge/YouTube-Watch%20Demo-FF0000?logo=youtube&logoColor=white)](https://www.youtube.com/watch?v=TlFY827xF1s)
[![Play Game](https://img.shields.io/badge/Play-Live%20Game-2EA44F?logo=googlechrome&logoColor=white)](https://legends-of-the-eternal-realm-qyhy.onrender.com)
[![Hackathon](https://img.shields.io/badge/Hackathon-Sky's%20the%20Limit%202026-172B4D)](https://github.com/u19725505-star/legends-of-the-eternal-realm)


A player chooses a champion and joins two AI allies in a 3-v-3 battle against three AI opponents. Teams fight to control the central Astral Relic across seven playable champions and seven distinct realms.

## Judge links

- **Play the game:** https://legends-of-the-eternal-realm-qyhy.onrender.com
- **Source code:** [View source repository](https://github.com/u19725505-star/legends-of-the-eternal-realm)
- **Hackathon entry:** Cloud9 x JetBrains: Sky's The Limit 2026 — **Category 3: Event Mini Game**
- **Bonus prize submission:** [Best AI-Powered Workflow Story — read the case study](docs/BONUS_AI_WORKFLOW_CASE_STUDY.md)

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

The project is presented against the five judging criteria:

| Criterion | Evidence in this project |
| --- | --- |
| **Technological implementation** | JetBrains Air and Junie were used in development. The game has modular JavaScript systems for combat, abilities, AI, arenas, rendering, input, audio, and progression, plus automated tests. |
| **Design** | A complete browser game experience: title screen, selection, tutorial, match HUD, pause, results, settings, local saves, and replay. |
| **Potential impact** | A free, browser-accessible fan activity with a short-start path intended for event-booth play; no account or installation is needed. |
| **Quality of the idea** | An original fantasy 3-v-3 objective game combining champion roles, AI teammates and opponents, and realm-specific mechanics. |
| **Presentation** | The live demo and walkthrough above provide a direct route through the working game. A concise public video should show the complete player loop. |

## Bonus Prize: Best AI-Powered Workflow Story

**Bonus submission:** [Read the Best AI-Powered Workflow Story case study](docs/BONUS_AI_WORKFLOW_CASE_STUDY.md).

This case study explains how I used **JetBrains Air** and **Junie** while building the game: the development challenges, where AI assistance helped accelerate implementation and problem-solving, and how I reviewed and validated the resulting work.

It includes concrete examples from the codebase, including the Astral Relic capture logic, role-based AI decision-making, and versioned save-data migration. It also links to representative commits and explains the role of automated tests, simulations, and human review.

Here are two short excerpts from the actual implementation.

**Contested objective handling** — in `js/game/match.js`, the Relic stops advancing when both teams occupy its zone:

```js
if (inside[0].length && inside[1].length) {
  r.status = 'contested';
  for (const u of [...inside[0], ...inside[1]]) {
    u.stats.contestSeconds += dt;
  }
}
```

**Tactical target selection** — in `js/game/ai.js`, AI decision-making gives priority to enemies threatening the objective and encourages teammates to focus the same target:

```js
let score = -d + (1 - e.hp / e.maxHp) * 260;
if (inZone(e)) score += 220;
if (ai.target === e) score += 120;

for (const a of match.units) {
  if (a !== u && a.alive && a.team === u.team && a.ai && a.ai.target === e) {
    score += 60;
    break;
  }
}
```

The full [bonus case study](docs/BONUS_AI_WORKFLOW_CASE_STUDY.md) explains the engineering challenges behind these examples, how JetBrains Air and Junie supported the work, and how I reviewed and tested the changes.

The case study is provided as the written companion submission for the optional **Best AI-Powered Workflow Story** bonus prize, alongside the primary Category 3 entry.

## Technical overview

- **Runtime:** HTML, CSS, JavaScript ES modules, Canvas 2D, and Web Audio.
- **Game systems:** `js/game/` contains match, combat, ability, AI, arena, and realm logic.
- **Data:** `js/data/` contains champion, realm, lore, tutorial, and progression definitions.
- **UI and rendering:** `js/ui/` and `js/render/` provide the screens, HUD, procedural visuals, and effects.
- **Hosting:** Render Static Site serves the browser application. Gameplay and saves do not require a runtime game server.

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

The copy-ready Devpost Project Story, including all six image embeds and the architecture diagram, is maintained in [`docs/DEVPOST_PROJECT_STORY.md`](docs/DEVPOST_PROJECT_STORY.md). Use that file's contents in the existing Devpost project's **Project Story** field.

## Licence

MIT — see [LICENSE](LICENSE).
