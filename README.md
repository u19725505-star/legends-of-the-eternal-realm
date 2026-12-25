# Legends of the Eternal Realm
### Chapter I: First Awakening

An original fantasy action-strategy game that runs directly in your browser. Pick a champion, lead your team into the
Observatory of First Light and **capture and defend the Astral Relic** against the Hollow Court.

**Play:** https://u19725505-star.github.io/legends-of-the-eternal-realm/

Free, no accounts, no purchases, no tracking. Built with HTML5, CSS3, JavaScript ES modules and Canvas 2D — no
frameworks, no build step, no backend. Progress is stored only in your browser (LocalStorage).

> **Status:** first playable release. Automated and simulated-browser tests pass; it has **not yet been tested on
> real iPad/iPhone/Android hardware** (see [docs/TEST_PLAN.md](docs/TEST_PLAN.md)). Screenshots are not included because
> none were captured from a real browser.

---

## Story

The Eternal Realm is seven worlds braided around a single heart of light: the **Eternal Core**. Then came the
**First Fracture**. The Core cracked, the realms drifted, and the seven factions began to quarrel over what should be done
with the power spilling from the wound — seal it, hide it, heal it, forge it, study it, sing to it, or simply hold it.

You awaken as a new champion in **Dawnspire Reach**. In the shattered orrery of the **Observatory of First Light** an
**Astral Relic** — a shard of the Core — still hovers. The **Hollow Court**, people emptied by the Fracture, have come to
drain it. Chapter I is the first of seven realms; the architecture is built for the rest.

## Gameplay overview — ASTRAL RELIC: Capture and Defend

* 3 v 3 top-down arena combat: you and two AI allies against three AI Hollow Court champions.
* Stand in the **Relic circle** with no enemy inside to attune the Relic (more champions = faster). Both teams inside =
  **contested**. Reach **100 %** to win; if time (6:00) runs out the higher attunement wins.
* **Kills never win the match** — they clear the circle and buy tempo. Fallen champions respawn at their ward after a few
  seconds; wards heal friends and scorch intruders.
* Three difficulty levels (Initiate, Warrior, Legend) tune only the *enemy* team.

## Champions

| Champion | Role | Playable | Identity |
| --- | --- | --- | --- |
| **Auren — Dawnwarden** | Guardian | ✅ | Shields allies, stuns on contact, holds the circle |
| **Nyriel — Moonlit Edge** | Assassin | ✅ | Blink, stealth, burst; ultimate teleports and shreds a target |
| **Thorne — Rootbound Keeper** | Warden | ✅ | Roots, briars and healing; turns the circle into a thicket |
| Sorrel Vance — Cinder Marksman | Ranged damage | designed only | Long-range fire |
| Zephyra Voss — Stormbinder | Elemental mage | designed only | Combo elements |
| Ilyra — Tidesinger | Support | designed only | Shields and revive |
| Dunmar Holdfast — Hearthforged Colossus | Heavy frontline | designed only | Armour and leaps |

Each playable champion has a basic attack, three abilities, an ultimate, stats, cooldowns and movement characteristics.
Full details: [docs/CHAMPION_ROSTER.md](docs/CHAMPION_ROSTER.md). The four unfinished champions are shown as "Awakening
soon" and cannot be selected.

## Controls

| | Desktop | Touch (iPad / phone) |
| --- | --- | --- |
| Move | `W A S D` / arrow keys | Drag on the left half (floating joystick) |
| Aim | Mouse | Auto-aim at the nearest enemy; drag from a button to aim manually |
| Basic attack | Left click / `Space` (hold) | Hold the big attack button |
| Abilities | `Q` `E` `F` (or `1` `2` `3`), right-click = 2nd ability | Tap an ability button (drag to aim) |
| Ultimate | `R` (or `4`) | Orange ultimate button |
| Pause | `Esc` / `P` | Pause button (the game also auto-pauses when you leave the tab) |

Scrolling, pinch-zoom and text selection are only blocked while a match is running; menus behave normally.

## Features

* Seven designed champions, three fully playable, with distinct procedural silhouettes and animations.
* A real objective mode: capture, contest, drain, time-out rules, respawns, results screen with statistics.
* Role-based AI (objective / aggressive / defensive) with target selection, retreat, steering and ability use.
* Combat systems: cones, projectiles, zones, dashes, blinks, channels, shields, healing, stun/root/slow, knock-back, stealth.
* Procedural Canvas 2D art: atmospheric arena, cracked orrery, glowing Relic, spell effects, particles, screen shake, minimap.
* Procedural WebAudio sound effects and ambience (no audio files).
* Local progression: profile, XP/levels, champion mastery, match history, statistics, 12 achievements, daily challenges,
  unlockable cosmetics (tint / footstep trail / title) — visual only.
* Versioned, migration-ready LocalStorage save with corruption backup and in-memory fallback.
* Lore codex with the seven realms, seven factions and the Hollow Court.

## Technical architecture

Plain ES modules, no dependencies. The simulation (`js/game/`) is pure JavaScript with no DOM access and is unit-tested in
Node; rendering, audio, input and UI are separate modules that consume simulation events.

```
index.html · css/style.css · assets/favicon.svg
js/main.js                game loop, navigation, lifecycle
js/core/    util · storage · input · audio
js/data/    champions · lore · progression-data
js/game/    arena · combat · abilities · ai · match        (pure simulation)
js/systems/ progression
js/render/  renderer · champion-art · fx
js/ui/      ui (screens + HUD)
tests/      node:test suites, jsdom smoke test, render tool
docs/       design, architecture, test plan, roster
```

See [docs/TECHNICAL_ARCHITECTURE.md](docs/TECHNICAL_ARCHITECTURE.md) and [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

## Run locally

ES modules need an HTTP server (opening `index.html` via `file://` is blocked by browsers):

```bash
git clone https://github.com/u19725505-star/legends-of-the-eternal-realm.git
cd legends-of-the-eternal-realm
python3 -m http.server 8080      # or: npm start / npx serve
# open http://localhost:8080
```

### Tests

```bash
npm test                          # Node >= 20; no install needed for the core suites
npm install --no-save jsdom       # optional: enables the simulated-browser smoke test
```

## Deploy to GitHub Pages

The repository deploys itself with GitHub Actions (`.github/workflows/pages.yml`): every push to `main` runs the tests and
publishes `index.html`, `css/`, `js/` and `assets/`.

1. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Push to `main` (or run the workflow manually from the **Actions** tab).
3. The game appears at `https://<user>.github.io/legends-of-the-eternal-realm/`.

All asset paths are relative, so the site works from the project sub-path. A `.nojekyll` file disables Jekyll processing.
Alternative without Actions: Settings → Pages → *Deploy from a branch* → `main` / `(root)`.

## Known limitations

* **Not verified on real iPad/iPhone/Android devices** — see the manual checklist in `docs/TEST_PLAN.md`.
* Balance comes from AI-vs-AI simulation, not from human playtesting; AI is heuristic and can be exploited.
* Only one realm, one arena and one mode. Four champions are design documents only.
* All art is procedural; there are no hand-made sprites. Audio is synthesised and intentionally simple.
* Portrait orientation on phones works but is cramped (a hint asks you to rotate).
* Safari may purge LocalStorage for sites not visited for ~7 days; progress is local-only by design (no cloud save).
* No gamepad support, no online or local multiplayer.

## Roadmap

1. Real-device QA pass and tuning (touch sizes, performance, balance).
2. Implement Sorrel, Zephyra, Ilyra and Dunmar.
3. Chapter II: Moonveil Marches arena, new objective variants and bosses.
4. Accessibility: colour-blind palettes, adjustable aim assist, larger HUD option.
5. Optional cosmetic expansion (cosmetic-only; never pay-to-win).

## License & originality

Source code: MIT. All characters, names, lore, artwork, audio and UI are original to this project; no third-party assets
are used.
