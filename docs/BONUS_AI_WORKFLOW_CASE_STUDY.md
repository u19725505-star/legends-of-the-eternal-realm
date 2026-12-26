# Best AI-Powered Workflow Story
## How I built Legends of the Eternal Realm with JetBrains Air and Junie

For this project, I wanted to build more than a small arena prototype. I set out to create a complete browser game: a champion-selection experience, a three-versus-three match, AI-controlled teammates and opponents, a contested objective, seven playable champions, seven realms, progression, a tutorial, and a proper results-and-replay loop.

The challenge was bringing all of those pieces together while keeping the game understandable, testable, and playable in a browser. JetBrains Air and Junie became part of my day-to-day development workflow and helped me move through that work more efficiently.

## How I used the tools

I used **JetBrains Air as my agentic development environment** and **Junie as the AI coding agent**. I brought the feature goals and engineering problems to the workflow, used AI assistance to explore implementation approaches, work through code changes, investigate defects, develop tests and simulation tooling, and improve technical documentation.

I did not treat generated code as automatically correct. I reviewed proposed changes, considered how they affected the existing architecture, and used the project's checks and the running game to validate the result. The creative direction, feature priorities, and decisions about what to keep remained mine.

## Three concrete examples

### 1. Turning the Astral Relic into a real objective

One of the most important design decisions was making the match about controlling an objective rather than simply eliminating opponents. The Relic needed to respond correctly when one team entered the zone, when both teams contested it, and when the zone was empty.

Junie assisted with implementation and iteration around this gameplay system. The resulting logic is kept in `js/game/match.js`, separate from rendering and screen code. This is an excerpt from the actual implementation:

```js
if (inside[0].length && inside[1].length) {
  r.status = 'contested';
  for (const u of [...inside[0], ...inside[1]]) {
    u.stats.contestSeconds += dt;
  }
} else if (inside[0].length || inside[1].length) {
  const t = inside[0].length ? TEAM_PLAYER : TEAM_ENEMY;
  const o = 1 - t;
  const n = inside[t].length;
  const rate = cfg.baseCaptureRate * (1 + cfg.stackBonus * (n - 1));

  r.progress[t] = Math.min(100, r.progress[t] + rate * dt);
  r.progress[o] = Math.max(
    0,
    r.progress[o] - rate * cfg.drainFactor * dt
  );
}
```

The important detail is that both teams in the zone means the objective is contested; neither side advances attunement. When only one team holds it, its progress increases while the opposing meter drains. Keeping this rule in the simulation layer made it possible to test the mechanic without depending on the visual interface.

### 2. Giving AI teammates and opponents different jobs

A three-versus-three match would not feel convincing if every AI champion simply chased the nearest enemy. The AI therefore uses distinct tactical roles: objective, aggressive, and defensive. Its decisions account for the Relic, nearby opponents, health, team activity, and the current match situation.

For example, the AI scores possible targets using distance, remaining health, whether an enemy is inside the objective zone, and whether a teammate is already focusing that target:

```js
let score = -d + (1 - e.hp / e.maxHp) * 260;

if (inZone(e)) score += 220;
if (e.isPlayer) score += ai.role === 'aggressive' ? 220 : 90;
if (ai.target === e) score += 120;

for (const a of match.units) {
  if (a !== u && a.alive && a.team === u.team && a.ai && a.ai.target === e) {
    score += 60;
    break;
  }
}
```

This is an excerpt from `js/game/ai.js`. It illustrates how the AI can prioritize an intruder threatening the Relic and coordinate focus fire instead of behaving like three unrelated opponents. AI assistance helped me iterate on this kind of decision logic while keeping it in a dedicated module.

### 3. Making progression and saved games resilient

I also wanted matches to matter after the result screen. The game tracks experience, champion mastery, achievements, daily challenges, cosmetics, match history, and realm records. That introduced another engineering concern: browser saves need to survive changes as the game evolves.

Junie assisted with implementation and defect investigation across the supporting systems. The save layer uses a version number and an explicit migration function. For example, the existing version-one migration adds newer save fields while preserving the player's previous data:

```js
export const migrations = {
  1: (data) => {
    data.realms = data.realms && typeof data.realms === 'object' ? data.realms : {};
    data.codex = data.codex && typeof data.codex === 'object'
      ? data.codex
      : { realms: {} };

    data.settings = data.settings && typeof data.settings === 'object'
      ? data.settings
      : {};

    if (data.settings.sfxVolume === undefined) data.settings.sfxVolume = 1;
    if (data.settings.ambientVolume === undefined) data.settings.ambientVolume = 0.6;
    data.settings.tutorialDone = !!(data.stats && data.stats.matches > 0);

    return data;
  },
};
```

This excerpt comes from `js/core/storage.js`. The wider save system also repairs missing or incorrectly shaped fields, backs up corrupt data, and supports import and restore. That work helped make the game feel like a complete experience rather than a demo that forgets everything after a refresh.

## From AI-assisted changes to a tested release

AI assistance was particularly useful when a feature crossed several parts of the codebase. The game separates simulation, champion and realm data, progression, rendering, input, audio, and UI orchestration. That structure gave me a way to work on a specific problem without turning every change into a rewrite of the entire game.

A few examples of work preserved in the repository:

- [Astral Relic pacing and gameplay-balance work](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/e29a3369fb3ff0dddeb4da55cd53c1c98aac77de) — simulation tooling, AI-versus-AI experiments, gameplay adjustments, and tests.
- [Champion-screen resilience fix](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/bf5d462944a19762726b8299bb3f5f04bb9aee8b) — failure handling and a regression test.
- [Render hosting and deployment work](https://github.com/u19725505-star/legends-of-the-eternal-realm/commit/0e05cf226ef45ec91c9fe4ee5bd24bd327b29e58) — hosting configuration and deployment checks.

The repository includes 137 automated tests, along with separate tooling for AI-versus-AI simulations, headless browser flows, screenshots, and live-site asset checks. I used these tools as feedback during development; I also reviewed changes and manually played the deployed game. Simulations help expose repeatable problems, but they cannot tell me whether a game is genuinely enjoyable for people. That still requires human playtesting.

## What AI changed about my workflow

The biggest benefit was momentum. Instead of getting stuck for long stretches on a difficult subsystem, I could use Junie to help investigate the problem, consider an implementation, and move into a review-and-test cycle. That was especially valuable for interconnected systems such as objective control, AI behaviour, save compatibility, and deployment.

Just as important, the workflow did not remove the need for engineering judgment. I still had to define what the game should do, decide whether a proposed solution fit the design, review the code, run checks, and verify the experience in the browser. AI helped accelerate the work; it did not replace ownership of the result.

**Tools used:** JetBrains Air and Junie.

**Primary project:** [Legends of the Eternal Realm — play the game](https://legends-of-the-eternal-realm-qyhy.onrender.com)

**Source repository:** [u19725505-star/legends-of-the-eternal-realm](https://github.com/u19725505-star/legends-of-the-eternal-realm)
