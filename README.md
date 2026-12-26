# Legends of the Eternal Realm
### Chapter I: First Awakening — Complete Edition

An original fantasy action-strategy game for the browser. Pick one of **seven champions**, choose one of **seven realms**
and fight a 3 v 3 battle for the **Astral Relic**. Built with HTML5 Canvas 2D and plain JavaScript ES modules: no
frameworks, no backend, no paid services, no purchases — free to build, host and play.

**Play:** https://u19725505-star.github.io/legends-of-the-eternal-realm/

> All characters, lore, art (drawn procedurally on canvas), sounds (synthesised with WebAudio) and interfaces are original.
> The game takes broad inspiration from the engagement loops of champion-based action games without copying any of them.

## Story

The Eternal Realm is seven worlds braided around a single heart of light: the **Eternal Core**. The **First Fracture** cracked it,
the realms drifted, and seven factions now quarrel over what to do with the power spilling out: seal it (Dawn Vigil), hide it (Moonveil Circle),
let it heal the world (Rootbound Wardens), forge it into a weapon (Ember Concord), study it (Tempest Conclave), sing it back to harmony
(Choir of Still Water) or simply hold it (Ironhold Bastion). Shards of the Core — **Astral Relics** — hover in every realm, and the
**Hollow Court**, those emptied by the Fracture, drains them dry. You are a newly awakened champion.

## Gameplay overview

- **Mode: Astral Relic — Capture and Defend (3 v 3).** You and two AI allies against three AI champions.
- Stand in the Relic circle with no enemy inside to attune it; reach **100 %** to win. Both teams inside = contested. At 6:00 the higher
  attunement wins; ties are broken by kills, then damage. Kills otherwise clear the circle and buy time. Dead champions respawn at their ward.
- Opponents use the same cooldowns and crowd control as you, in three roles (objective, aggressive, defensive), retreat when hurt,
  avoid hazards and dodge telegraphed attacks. Three difficulties: Initiate, Warrior, Legend.
- A guided **tutorial** teaches movement, the Relic, attacks, abilities and the ultimate.

### Seven champions (all playable)

| Champion | Role | Identity |
| --- | --- | --- |
| **Auren** — Dawnwarden | Guardian | Shields, stuns, holds the Relic |
| **Nyriel** — Moonlit Edge | Assassin | Blink, burst, vanish |
| **Thorne** — Rootbound Keeper | Warden | Roots, thorns, healing |
| **Sorrel Vance** — Cinder Marksman | Ranged Damage | Longest reach, burn, traps, Pyre Salvo |
| **Zephyra Voss** — Stormbinder | Elemental Mage | Chill → Shock → Burn combos, storm ultimate |
| **Ilyra** — Tidesinger | Support | Heals, pulls, shields, **revives a fallen ally** |
| **Dunmar Holdfast** — Hearthforged Colossus | Heavy Frontline | Tempered Plate armour, grapple, leap-slam |

Full kits: [`docs/CHAMPION_ROSTER.md`](docs/CHAMPION_ROSTER.md).

### Seven realms (all playable, each with its own rule)

| Realm | Mechanic |
| --- | --- |
| Dawnspire Reach | **Sunburst Pulse** — the Relic periodically hurls everyone out of the circle |
| Moonveil Marches | **Moonmist** — mist banks cloak champions until they attack |
| Rootbound Wilds | **Overgrowth** — slowing brambles, healing blooms |
| Cinderfall Expanse | **Molten Pools** — lava that burns and cuts the lanes |
| Stormcrown Peaks | **Lightning Storm** — telegraphed strikes that stun both teams |
| Stillwater Deep | **Tidal Currents** — swirls and streams carry champions |
| Ironhold Deeps | **Forge Vents** — telegraphed eruptions with knock-back, dense walls |

Design details: [`docs/GAME_DESIGN.md`](docs/GAME_DESIGN.md).

## Controls

| | Desktop | Touch (iPad / phone) |
| --- | --- | --- |
| Move | `W A S D` / arrows | drag on the left side (floating joystick) |
| Aim | mouse | auto-aims at the nearest enemy; drag from a button to aim manually |
| Basic attack | left click / `Space` (hold) | hold the big attack button |
| Abilities | `Q` `E` `F` (or `1` `2` `3`) | tap the ability buttons |
| Ultimate | `R` (or `4`) | the glowing top button |
| Pause | `Esc` / `P` | pause button (also auto-pauses when you leave the tab) |

Zoom, scrolling and text selection are blocked only while a match is running.

## Features

- Title screen, realm select (live previews), champion select with full ability descriptions, realm introductions, loading tips.
- HUD: health, shields, status effects, cooldown rings, objective bars, timer, score, minimap, relic pointer, announcer, respawn timer.
- Pause menu, victory / defeat presentation, results with scoreboard and XP breakdown.
- **Progression** (local, versioned LocalStorage): profile, XP/levels, mastery for all seven champions, 17 achievements, daily challenges,
  cosmetic tints/trails/titles (visual only), match history, per-realm records, Lore Codex that unlocks realm chronicles as you visit them.
- **Settings:** master / effects / ambience volume, mute, visual-effects quality (Auto/High/Low), screen shake, default difficulty,
  save export / import, backup restore, reset.
- Save migration (v1 → v2) and recovery from corrupt data.
- Procedural art and effects, synthesised audio with a different ambience per realm, responsive layouts for desktop, iPad and phones (landscape recommended).

## Technical architecture

Pure-simulation `game/` modules (no DOM, run in Node), data-driven `data/` (champions, realms, lore, progression), `render/` (Canvas 2D),
`ui/` (DOM screens), `core/` (input, audio, storage) and `main.js` wiring. See [`docs/TECHNICAL_ARCHITECTURE.md`](docs/TECHNICAL_ARCHITECTURE.md).

## Run locally

```bash
git clone https://github.com/u19725505-star/legends-of-the-eternal-realm.git
cd legends-of-the-eternal-realm
npm start            # python3 -m http.server 8080  ->  http://localhost:8080
```

ES modules require HTTP (opening `index.html` from `file://` will not work). Any static server works.

```bash
npm ci               # dev-only tooling (jsdom) for the browser-flow test; the game has no dependencies
npm run check        # syntax + import check
npm test             # 137 tests (needs Node >= 22.22)
```

Append `?debug` to the URL to expose `window.__eternalRealm` for experiments.

## Render deployment (primary hosting)

Hosting runs through **Render** as a free *Static Site*, configured by [`render.yaml`](render.yaml) (a Render Blueprint). There is no backend and no build dependency.

**One-time setup (owner action; it cannot be done from this repository):**
1. Render dashboard → **New → Blueprint** → connect GitHub → pick `u19725505-star/legends-of-the-eternal-realm` → **Apply**.
2. Render builds `dist/` (only `index.html`, `css`, `js`, `assets`) and gives a URL such as `https://legends-of-the-eternal-realm.onrender.com`.
3. In GitHub: Settings → Secrets and variables → Actions → Variables → add `RENDER_URL` with that URL. CI then crawls the Render site after each push to `main`.

**Behaviour:** `autoDeployTrigger: checksPass` means Render deploys `main` only after the GitHub `test` check passes, so failing tests block the release.
Headers: `nosniff`, referrer policy, frame protection; HTML, JS and CSS are revalidated on every load so players never mix old and new modules.
Saved progress lives in the browser per web address, so the Render URL starts with an empty profile.

**Status:** `render.yaml` is validated by `tests/render-config.test.mjs` and its staged `dist/` files were crawled from a local server. The Render service itself has **not** been created or visited from here, so the live Render URL is unverified.
Verify it after setup: `node tests/tools/verify-live.mjs <RENDER_URL> --expect screen-realms` and `node tests/tools/browser-e2e.mjs --url <RENDER_URL>`.

## GitHub Pages deployment (legacy fallback)

The site is plain static files at the repository root with relative paths, so it runs from the project sub-path.

1. **Branch mode (currently enabled; confirmed via the GitHub API: `build_type: legacy`, source `main` `/`):** Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
   Every push to `main` is published by GitHub itself. **Passing tests do not gate this publish** — the workflow below runs in parallel and can only report a problem after the fact.
2. **Actions mode (optional):** Settings → Pages → Source: *GitHub Actions*, then create the repository variable `PAGES_MODE` = `actions`.
   The `deploy` job in `.github/workflows/pages.yml` then publishes `index.html`, `css`, `js`, `assets` after the tests pass.

On every push the workflow runs `npm run check` and `npm test`, then (branch mode) `tests/tools/verify-live.mjs` fetches the live site and every
module it imports (this proves the files are served, not that the game runs in a browser). Only the optional Actions mode makes the `deploy` job depend on the tests.
See [`docs/TECHNICAL_ARCHITECTURE.md`](docs/TECHNICAL_ARCHITECTURE.md#deployment).

## Testing — what was and was not verified

- **Real browser (headless desktop Chromium, automated):** `tests/tools/browser-e2e.mjs` passed 56 of 56 checks on the final code (re-run on the Phase 2 balance commit): load with no console errors, all seven realms started and left, pause/resume, forfeit,
  one full match to its natural result, saved progress surviving a reload, and phone / tablet touch viewports. It found and fixed a real layout bug (the "Choose Champion" button was off-screen on a landscape phone). Details in [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md).
  This is not Safari, not a physical device and not a human playthrough.
- **Automated (137 tests, all passing locally with `npm run check` and `npm test`):** combat, all seven champions' basic attacks and abilities, every realm's layout, symmetry, navigation and mechanic, AI behaviour,
  Relic capture/contest/drain, win/loss, respawn, progression, save migration, tutorial, static consistency and a simulated-browser (jsdom) walk through the whole UI.
- **Release audit:** valid-JSON saves with wrongly typed fields (profile, stats, mastery, history, cosmetics, codex …) used to crash match recording and are now
  repaired on load; corrupt or zero-length aim values are sanitised before any attack or ability. Both have regression tests, and a stress run of all seven champions
  in all seven realms with hostile aim input produced no non-finite state.
- **Accessibility / mobile audit (second release audit):**
  - *Bug fixed:* **Esc / P paused the game but never resumed it** (the input manager was disabled while paused, although the pause menu says "Esc / P to resume"). One key handler in `input.js` now toggles pause exactly once per press.
  - *Fixed:* focus moves to each screen's heading and is released when a match starts; the pause menu is a real dialog (focus on Resume, Tab trapped, focus released on resume); the profile chip works with Enter / Space;
    selected realm / champion / difficulty / tab buttons expose `aria-pressed`; ability buttons announce "ready" or "recharging, N seconds"; match announcements, the verdict and fatal errors use live regions / `role="alert"`;
    keyboard focus has a visible ring; Hollow Court champions have a **dashed** team ring so teams are not told apart by colour alone.
  - *Fixed (mobile):* pinch-zoom is no longer disabled in menus (it is still locked during play by `touch-action` and a `gesturestart` guard); the save textarea is 16 px so iOS does not zoom on focus;
    audio resumes from iOS's `interrupted` state, unlock also listens for `touchend`/`click`, resumes when the tab becomes visible again, and a rejected `resume()` can no longer reach the fatal-error screen.
  - Checked by automated test: contrast of the core text colours (≥ 4.5:1), accessible names on all buttons, markup roles, focus style, and the keyboard / focus flow in jsdom.
    **Not** checked: a real screen reader (VoiceOver, TalkBack, NVDA), real colour-blind users, real devices.
- **Rendering:** the real renderer was run on a real canvas implementation and the output inspected (not committed).
- **Not tested:** screen readers, real iPad Safari, iPhone, Android, Firefox or desktop Safari, real-device performance and audio, human-played balance.
  The checklist is in [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md). No screenshots are committed.

## Known limitations

- Single-player only (no online play, accounts or leaderboards — by design).
- Balance comes from AI-vs-AI simulation (latest paired Warrior run, 2,408 matches: Thorne 57 %, Dunmar 56 %, Auren 54 %, Ilyra 50 %, Sorrel 47 %, Zephyra 43 %, Nyriel 43 %; see `docs/reports/step3b-balance-changes.md`).
  Only Ilyra is inside a 45–55 % target; Auren, Thorne and Dunmar remain strong and Nyriel, Sorrel and Zephyra weak in AI hands. It has not been tuned by human play.
- Not tested on real devices; very old browsers without ES modules/Canvas 2D are unsupported. Large arenas use a big cached canvas, which should be fine on
  recent iPads but is unmeasured on low-memory devices (Low effects mode is available).
- Touch auto-aim for point abilities targets the nearest enemy; use drag-to-aim for precise placement.
- Audio is synthesised and intentionally simple; there is no music score.
- No gamepad support.

## Roadmap

Further chapters and factions, new champions beyond the first seven, additional modes, gamepad support, a music score, accessibility options
(colour-blind palettes, reduced-effects presets) and real-device tuning.

## Credits & licence

Design, code and procedural art: original. MIT licence — see [`LICENSE`](LICENSE).
