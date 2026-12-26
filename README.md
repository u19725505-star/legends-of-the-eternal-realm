# Legends of the Eternal Realm
### Chapter I: First Awakening — Complete Edition

**An original browser-based fantasy action-strategy game built with JetBrains Air and Junie.**

Choose a champion, enter a realm, and fight alongside two AI allies to control the Astral Relic against three AI opponents. Seven playable champions, seven distinct arenas, tactical abilities, realm hazards, and persistent local progression make each match a different contest.

<details>
<summary><strong>Judge quick links</strong></summary>

- **Play the live game:** https://legends-of-the-eternal-realm-qyhy.onrender.com
- **Public source repository:** https://github.com/u19725505-star/legends-of-the-eternal-realm
- **Category:** Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — **Category 3: Event Mini Game**
- **AI workflow case study:** [How JetBrains Air and Junie were used](#ai-powered-development-workflow)
- **Demo video:** Add the public YouTube URL here before the Devpost submission. The required video must be no longer than 3 minutes.
</details>

## Play

<https://legends-of-the-eternal-realm-qyhy.onrender.com>

The game is free to play in a modern browser. No account, sign-in, purchase, game download, backend, or third-party runtime service is required. Progress is stored locally in the player's browser for this site.

**Fastest first visit:** choose **⚡ 2-Minute Quick Match** on the title screen. It starts immediately with the saved champion, realm, and difficulty. For the full experience, choose **Begin Awakening**, select a realm and champion, then enter the standard match. The optional guided tutorial explains movement, the Relic, attacks, abilities, and the ultimate. The tutorial can be replayed from the title screen or Controls & Rules screen.

## The game in one minute

The Eternal Core fractured into seven realms. Seven factions disagree about how its power should be used, while the Hollow Court drains the remaining Astral Relics. You are a newly awakened champion fighting to reclaim one.

**Astral Relic — Capture and Defend** is a 3-v-3 objective mode:
- You control one champion and fight with two AI allies against three AI opponents.
- Stand in the central Relic circle while no enemy is inside to attune it.
- If both teams occupy the circle, the objective is contested.
- Reach 100% attunement to win. If the match clock expires first, the higher attunement wins; kills and then damage resolve a tie.
- **2-Minute Quick Match:** a separate short-session ruleset with a 120-second clock and faster Relic attunement. It preserves the same 3-v-3 objective and is designed for event-booth turnover. The standard mode retains its six-minute clock.
- Choose Initiate, Warrior, or Legend difficulty.

Kills create openings; controlling the objective wins the match.

## Judge walkthrough

This route gives judges a clear end-to-end view of the product:

1. **Launch:** open the live Render link. The title screen is the entry point; no account or setup is required.
2. **Fast booth route:** tap **⚡ 2-Minute Quick Match** to begin immediately with the saved champion, realm, and difficulty. Play the 120-second round, view the result, and choose Play Again for a clean reset.
3. **Explore the worlds:** for the full experience, open realm selection and inspect the seven distinct arenas and their signature mechanics.
4. **Choose a play style:** open champion selection, review a champion's role and abilities, and select a difficulty.
5. **Learn the controls (optional):** start the guided tutorial to practise movement, locating and attuning the Relic, attacking, using an ability, and using the ultimate.
6. **Play the standard match:** move, aim, attack, manage cooldowns, work with AI allies, contest the central objective, and respond to the selected realm's hazards.
7. **See the outcome:** finish through Relic capture or the match timer and review the results, score, and progression rewards.
8. **Replay:** return to the game flow and start another match. Match history, realm records, mastery, and achievements persist locally.

### Controls

| Action | Desktop | Touch (iPad / phone) |
| --- | --- | --- |
| Move | W A S D / arrow keys | Drag the floating joystick on the left |
| Aim | Mouse | Auto-aim at nearest enemy; drag from an ability button to aim manually |
| Basic attack | Left click / hold Space | Hold the attack button |
| Abilities | Q / E / F or 1 / 2 / 3 | Tap ability buttons |
| Ultimate | R or 4 | Tap the glowing ultimate button |
| Pause | Esc / P | On-screen pause button; switching tabs also pauses |

Landscape orientation is recommended on phones and tablets.

## Seven playable champions

| Champion | Role | Signature play style |
| --- | --- | --- |
| **Auren — Dawnwarden** | Guardian | Shields, stuns, and holds the Relic |
| **Nyriel — Moonlit Edge** | Assassin | Blink, burst damage, and stealth |
| **Thorne — Rootbound Keeper** | Warden | Roots, area control, and healing |
| **Sorrel Vance — Cinder Marksman** | Ranged Damage | Long-range attacks, burn, and traps |
| **Zephyra Voss — Stormbinder** | Elemental Mage | Chill → Shock → Burn combos |
| **Ilyra — Tidesinger** | Support | Healing, pulls, shields, and ally revival |
| **Dunmar Holdfast — Hearthforged Colossus** | Heavy Frontline | Armour, grapples, and leap-slams |

Full abilities and stats: [Champion roster](docs/CHAMPION_ROSTER.md).

## Seven playable realms

| Realm | Signature mechanic |
| --- | --- |
| Dawnspire Reach | Sunburst Pulse pushes champions out of the Relic circle |
| Moonveil Marches | Moonmist conceals champions until they attack |
| Rootbound Wilds | Overgrowth brambles slow; blooms heal |
| Cinderfall Expanse | Molten pools damage champions who enter them |
| Stormcrown Peaks | Telegraph-marked lightning strikes stun caught champions |
| Stillwater Deep | Tidal currents move champions around the arena |
| Ironhold Deeps | Forge vents erupt after a warning and knock champions back |

Each arena is designed symmetrically so neither team receives a structural side advantage. More detail: [Game design](docs/GAME_DESIGN.md).

## Features and product design

- A complete game flow: title, realm selection, champion selection, realm introduction, match, pause, victory/defeat, and results.
- 3-v-3 objective combat with AI allies and opponents using objective, aggressive, and defensive roles.
- Seven distinct champion kits, each with a basic attack, three abilities, an ultimate, procedural character art, and champion-aware AI behaviour.
- Seven arenas with different layouts, visual identities, hazards, and gameplay rules.
- Readable combat feedback: health, shields, status effects, cooldowns, objective progress, match timer, minimap, telegraphs, and results.
- Guided tutorial with keyboard and touch instructions.
- Local profile, XP and levels, champion mastery, achievements, daily challenges, cosmetic tints/trails/titles, match history, realm records, and Lore Codex.
- Settings for audio, visual-effects quality, screen shake, and difficulty; save export/import, backup restore, and reset.
- Procedural visuals and synthesised audio with distinct realm ambience.
- Responsive desktop, tablet, and phone layouts with keyboard, mouse, and touch input.

## Cloud9 x JetBrains hackathon alignment

**Intended entry:** Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — **Category 3: Event Mini Game**.

The category brief asks for a fun, fast-paced game for Cloud9 and JetBrains event booths: easy to pick up, ideally playable in under three minutes, designed for repeated sessions, and able to show a complete start → play → score/end loop. It also asks entrants to demonstrate clean resets and responsiveness during sustained event use. GRID data is optional for this category.

### How this project aligns

| Category 3 goal | What the project demonstrates |
| --- | --- |
| A fan-facing game | Original fantasy world, seven champions, seven arenas, and a clear team objective |
| A complete playable loop | Start → select or one-tap quick play → match → victory/defeat → results → replay |
| Immediate access | Public Render browser demo; no account, install, or game backend; one-tap Quick Match starts from the title screen |
| Accessible input choices | Keyboard/mouse on desktop and touch controls on tablets and phones |
| Replay and retention | Multiple champions, realms, difficulties, local progression, achievements, and match history |
| Original presentation | Original names, lore, procedural artwork, UI, and synthesised sound; no Riot characters or copied assets |
| Repeatable hosting model | Static browser application with local saves and no runtime server dependency |

### Honest booth-readiness notes

The release now includes a dedicated **2-Minute Quick Match** for booth sessions. It is available directly from the title screen, starts with the saved champion/realm/difficulty, keeps the same 3-v-3 Astral Relic objective, and uses a 120-second match clock with faster objective pacing. The full standard mode remains six minutes. A completed quick round can be replayed from the results screen. A pause or interruption can extend real-world session time, so the two-minute target refers to active match time. The game stores personal match history and realm records locally, but it does **not** currently provide a shared/local live event leaderboard.

These distinctions matter: the category describes under-three-minute play as ideal and explicitly asks judges to consider booth turnover, reset behaviour, and sustained responsiveness. The current build demonstrates a complete replayable game loop, but a dedicated short-session booth mode and event leaderboard would strengthen its fit. Do not describe those features as implemented.

The game uses original creative content. It does not use Riot Games characters, names, artwork, or assets. GRID data is optional for Category 3 and is not required by this project.

### Award context

The organizer's listed prizes for Category 3 are:
- **Best of Category 3:** $6,000 USD, $100 Cloud9 Store gift card, one-year individual JetBrains All Products Pack discount, one-year GRID Premium Media Package for League of Legends and VALORANT, one GDC ticket, and one selected winner's GDC trip (round-trip economy airfare and standard hotel).
- **Category 3 runner-up:** $2,000 USD, $100 Cloud9 Store gift card, and one-year individual JetBrains All Products Pack discount.
- **Bonus — Best AI-Powered Workflow Story:** $1,000 USD, $100 Cloud9 Store gift card, and one-year individual JetBrains All Products Pack discount.

The AI workflow bonus is a separate optional award for a linked case study or short video showing the use of JetBrains IDEs, Junie, or JetBrains Air. A project may receive one category prize and up to one bonus prize. These are organizer-listed awards, not a claim that this project has won or is guaranteed to win.


## How the judges' criteria map to the implementation

The official rules give equal weight to five criteria:

1. **Technological implementation:** JetBrains Air and Junie were used in the development workflow; the game has a modular JavaScript/Canvas architecture, data-driven content, AI behaviour, a deterministic simulation layer, and automated tests.
2. **Design:** the project is a coherent product rather than a bare prototype: it includes navigation, selection, tutorial, matches, results, settings, audio, saves, progression, and responsive controls.
3. **Potential impact:** the intended audience is Cloud9 and JetBrains fans at live events. The product's value is an original, immediately accessible fan activity that can be launched in a browser without accounts or a game backend. The six-minute standard match is the current booth-turnover limitation.
4. **Quality of the idea:** the Astral Relic objective, seven faction identities, seven realm mechanics, and champion role interactions create an original fantasy action-strategy concept rather than a recreation of a Riot title.
5. **Presentation:** this README provides a judge route and feature map. The Devpost entry still needs a public YouTube demonstration of no more than three minutes showing the game working end-to-end.

## AI-powered development workflow

This section is the project's case-study link for the optional **Best AI-Powered Workflow Story** bonus category:

**Direct case-study URL:** https://github.com/u19725505-star/legends-of-the-eternal-realm#ai-powered-development-workflow

### Tools and responsibilities

- **JetBrains Air:** the agentic development environment used to work with the repository and coordinate coding-agent work.
- **Junie:** the AI coding agent used to implement and refine game systems, investigate defects, develop tests and simulation tooling, and prepare technical documentation.
- **Human developer:** set the project direction and constraints, reviewed proposed changes and results, chose which changes to keep, checked the repository and CI, and manually played the live release.

### Where the workflow is visible in the repository

- [Gameplay balance and Astral Relic pacing work](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/e29a3369fb3ff0dddeb4da55cd53c1c98aac77de) — Junie co-authored work on the balance-simulation harness, paired AI-vs-AI experiments, champion/AI adjustments, tests, and reports.
- [Junie planning artifact](.junie/plans/gameplay-completion-audit-and-roadmap.md) — the initial gameplay audit and roadmap are preserved in the repository as a historical planning record; later implementation, tests, and balance work superseded parts of that initial baseline.
- [Champion-screen resilience fix](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/bf5d462944a19762726b8299bb3f5f04bb9aee8b) — Junie co-authored a fix that keeps champion selection usable if procedural portrait drawing fails, with a regression test.
- [Render hosting and deployment verification](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/0e05cf226ef45ec91c9fe4ee5bd24bd327b29e58) — Junie co-authored hosting configuration, deployment checks, and supporting documentation.

### What the AI-assisted process looked like

1. Define the intended player experience and concrete engineering constraints before asking the agent to change code.
2. Use Junie for implementation, focused bug fixes, test coverage, simulation tools, and documentation.
3. Evaluate behaviour with repeatable automated tests and AI-vs-AI experiments rather than accepting an agent's claim that a feature works.
4. Review the findings and diffs, reject or revise changes that are not supported by evidence, and keep human decisions in control of the release.
5. Verify the deployed product separately from the source changes, then manually play the public game.

The balance reports explicitly label AI-vs-AI results as simulation evidence, not proof of human balance or fun. Automated tests likewise do not replace human testing on every physical device. This distinction is part of the workflow: agent output is treated as a proposal to test and review, not as proof by itself.

## Technical architecture

- **Runtime:** HTML5, CSS, JavaScript ES modules, Canvas 2D, and Web Audio.
- **Simulation:** `js/game/` contains the match, combat, abilities, AI, arena, and realm-mechanics systems. It is separated from the DOM and renderer so game rules can be tested headlessly.
- **Data:** `js/data/` contains champion, realm, lore, tutorial, and progression definitions.
- **Rendering and UI:** `js/render/` creates procedural realm/champion art and effects; `js/ui/` builds screens and the HUD.
- **Core systems:** `js/core/` handles input, audio, utilities, and versioned local storage; `js/systems/` handles progression.
- **Hosting:** Render Static Site. The build stages `index.html`, `css/`, `js/`, and `assets/` into `dist/`. Render auto-deploys `main` after the required GitHub test check passes.

More detail: [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md).

## Quality checks and evidence

- **140 automated tests** are intended to cover combat, champion abilities, AI, realm geometry and mechanics, Relic capture/contest/drain, match outcomes, respawn, progression, save migration/recovery, tutorial, static consistency, simulated UI behaviour, and quick-match rules.
- **Headless Chromium:** a prior audited build passed 56/56 browser checks, including navigation, pause/resume, forfeit, a complete match, saved progress after reload, and phone/tablet viewport checks.
- **Simulation:** AI-vs-AI match and balance tools exercise match completion, realm mechanics, and champion interactions. These are simulation results, not human balance results.
- **Live deployment:** the public game is hosted on Render at the link above. The Render CI workflow crawls the live site's HTML, CSS, and JavaScript modules after tests pass.

Automated tests and headless browser runs do not replace physical-device testing, real screen-reader testing, or broad human balance feedback. The developer has manually played the live release; that personal playthrough is separate from the automated test evidence.

## Run locally

Requirements: Node.js 22.22 or newer and Python 3 for the simple local server.

```bash
npm ci
npm run check
npm test
npm run start
```

Open http://localhost:8080. The game itself has no runtime package dependencies; `jsdom` is used only by the automated test suite.

## Known limitations

- Single-player only; no online multiplayer, player accounts, or network leaderboard.
- Standard matches retain a six-minute clock; Quick Match is a separate 120-second active-play format. Pauses and interruptions can extend elapsed wall-clock time.
- No local live event leaderboard.
- Balance evidence is AI-vs-AI simulation; broader human playtesting is still needed.
- Very old browsers without ES modules or Canvas 2D are unsupported.
- Touch auto-aim for point abilities targets the nearest enemy; drag-to-aim enables manual placement.
- Audio is synthesised; there is no music score or gamepad support.

## Hackathon submission checklist

| Requirement | Current status |
| --- | --- |
| Public source repository | Available at the GitHub link above |
| Root open-source licence | MIT `LICENSE` included |
| Working public website | Render live demo linked above |
| Project description and JetBrains tooling explanation | Documented in this README |
| Methodology write-up | Documented in the [AI workflow case study](#ai-powered-development-workflow) and project architecture sections |
| Category selection | Category 3: Event Mini Game |
| Public YouTube demo, maximum 3 minutes | **Add the final video URL to the Devpost submission** |
| Bonus Prize case-study URL | Use the direct [AI workflow case-study URL](https://github.com/u19725505-star/legends-of-the-eternal-realm#ai-powered-development-workflow) |

**Submission deadline shown on Devpost:** January 12, 2027 at 11:00 a.m. Pacific Time. The README and repository do not submit the project to Devpost; the entrant must complete the Devpost submission form and supply the required video and category.

## Credits and licence

Original game design, story, code, procedural art, and sound. Developed with JetBrains Air and Junie. MIT License — see [LICENSE](LICENSE).
