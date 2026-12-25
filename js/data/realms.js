/**
 * The seven realms of the Eternal Realm. Each realm is pure data: lore,
 * a visual theme (consumed by render/realm-art.js) and an `arena` that the
 * simulation uses (bounds, Relic, wards, spawns, obstacles, terrain and one
 * signature mechanic). Adding a realm = adding an entry here.
 *
 * Arena schema
 *   halfW, halfH            half extents of the playable area (world origin = centre)
 *   relic                   { x, y, zoneRadius }
 *   wards[2], spawns[2][3]  team 0 (player side, west) and team 1 (east)
 *   obstacles               [{ x, y, r, kind }] circular blockers (units AND projectiles)
 *   terrain                 [{ type, x, y, r, ... }] circular ground effects, see TERRAIN_TYPES
 *   mechanic                { type, ... } signature mechanic, see game/realm-mechanics.js
 *   theme                   visual identity (palette + look) read by the renderer
 *
 * Terrain types
 *   mist     units inside are cloaked from enemies until they attack (Moonveil)
 *   bramble  slows everyone inside (Rootbound)
 *   bloom    heals everyone inside (Rootbound)
 *   lava     burns everyone inside; AI steers around it (Cinderfall)
 *   current  pushes everyone inside. `swirl: ±1` circulates around the centre,
 *            `vx,vy` is a constant drift. `speed` is the push in units/s (Stillwater)
 *   vent     periodically erupts (telegraph -> burst + knockback) (Ironhold)
 *
 * All layouts are symmetric (mirror or 180° rotation) so the match is fair.
 */

/** Mirrors a list across the vertical axis (x -> -x), skipping points on the axis. */
function mirrorX(list) {
  const out = [];
  for (const o of list) {
    out.push(o);
    if (o.x !== 0) out.push({ ...o, x: -o.x });
  }
  return out;
}

/** Mirrors across both axes (4-way symmetry). */
function mirrorXY(list) {
  const out = [];
  for (const o of mirrorX(list)) {
    out.push(o);
    if (o.y !== 0) out.push({ ...o, y: -o.y });
  }
  return out;
}

/** 180° rotational symmetry: (x,y) -> (-x,-y). Vectors are negated too. */
function rotate180(list) {
  const out = [];
  for (const o of list) {
    out.push(o);
    const m = { ...o, x: -o.x, y: -o.y };
    if (o.vx !== undefined) { m.vx = -o.vx; m.vy = -o.vy; }
    out.push(m);
  }
  return out;
}

function standardSetup(halfW, wardInset = 170) {
  const wx = halfW - wardInset;
  return {
    wards: [
      { team: 0, x: -wx, y: 0, radius: 150 },
      { team: 1, x: wx, y: 0, radius: 150 },
    ],
    spawns: [
      [{ x: -wx, y: 0 }, { x: -wx + 40, y: -70 }, { x: -wx + 40, y: 70 }],
      [{ x: wx, y: 0 }, { x: wx - 40, y: -70 }, { x: wx - 40, y: 70 }],
    ],
  };
}

export const REALMS = [
  /* ------------------------------------------------------------------ */
  {
    id: 'dawnspire',
    name: 'Dawnspire Reach',
    arenaName: 'Observatory of First Light',
    faction: 'dawn',
    homeChampion: 'auren',
    playable: true,
    blurb: 'Sunlit highlands crowned by the Observatory of First Light. Where Chapter I begins.',
    lore:
      'Dawnspire Reach was the first realm to feel the Fracture and the last to stop burning. Its Observatory once charted the orbits of all seven worlds; now its orrery ' +
      'is frozen mid-turn, golden fault lines run through the flagstones like frozen lightning, and the Dawn Vigil still raises its torn banners every morning.',
    intro:
      'An Astral Relic — a shard of the Eternal Core — hovers above the shattered orrery. Attune it to your side before the Hollow Court drains it dry.',
    mechanicName: 'Sunburst Pulse',
    mechanicSummary: 'Every 40 seconds the Relic flares and hurls every champion out of the circle. Attunement is kept, but whoever is winning must re-take the ground.',
    environment: [
      'A cracked orrery still turns, tracing the orbits of worlds that no longer align.',
      'Dawn Vigil banners hang torn from the colonnade. Someone repaired them anyway.',
      'Golden fault lines — the First Fracture — run through the floor like frozen lightning.',
    ],
    theme: {
      id: 'dawnspire', shape: 'chamfer',
      void: ['#1b1440', '#0d0a24', '#05040f'], floor: ['#2d2748', '#38305a', '#2a2444'], rim: ['#6d5a3c', '#e8c984'], glow: '#ffd678', accent: '#f2c14e',
      look: 'Golden stone observatory platform floating in a violet star-field, engraved orrery rings and frozen planets around the Relic, glowing fault lines, tattered banners.',
    },
    arena: {
      id: 'observatory', name: 'Observatory of First Light', halfW: 1100, halfH: 700,
      relic: { x: 0, y: 0, zoneRadius: 175 },
      ...standardSetup(1100, 170),
      obstacles: [
        { x: -340, y: -250, r: 46 }, { x: 340, y: -250, r: 46 }, { x: -340, y: 250, r: 46 }, { x: 340, y: 250, r: 46 },
        { x: 0, y: -390, r: 54 }, { x: 0, y: 390, r: 54 },
        { x: -620, y: -400, r: 62 }, { x: 620, y: -400, r: 62 }, { x: -620, y: 400, r: 62 }, { x: 620, y: 400, r: 62 },
        { x: -610, y: 0, r: 38 }, { x: 610, y: 0, r: 38 },
      ].map((o) => ({ ...o, kind: 'pillar' })),
      terrain: [],
      mechanic: { type: 'sunburst', interval: 40, first: 30, radius: 215, knock: 240 },
    },
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'moonveil',
    name: 'Moonveil Marches',
    arenaName: 'The Silvermere Glade',
    faction: 'moonveil',
    homeChampion: 'nyriel',
    playable: true,
    blurb: 'Mist-bound forests where the moon never fully sets.',
    lore:
      'In the Marches the moon hangs motionless at the edge of the sky, and the mist that rolls off the Silvermere remembers every footstep taken in it. ' +
      'The Moonveil Circle hid a fragment of the Core here; its couriers can vanish in the fog — and so can anyone who learns the trick.',
    intro:
      'Pale mist curls between standing stones around a Relic that glows like a second moon. Nothing here is quite where it seems.',
    mechanicName: 'Moonmist',
    mechanicSummary: 'Mist banks cloak any champion standing in them from enemies until they attack or cast. Ambush from the fog — or avoid walking into it blind.',
    environment: [
      'The moon has not moved in forty years. The shadows have learned to wait.',
      'Standing stones carved with courier-marks lean toward the Relic like listeners.',
      'Silvermere water is perfectly still, and shows a sky with different stars.',
    ],
    theme: {
      id: 'moonveil', shape: 'round',
      void: ['#0e1634', '#080c22', '#03050f'], floor: ['#232b52', '#2c3563', '#202748'], rim: ['#46507e', '#b9c8ff'], glow: '#b9a2ff', accent: '#9b7dff',
      look: 'Circular glade of blue-violet moss and wet stone under a huge pale moon, drifting mist banks, leaning rune-carved standing stones, still silver pools, fireflies.',
    },
    arena: {
      id: 'silvermere', name: 'The Silvermere Glade', halfW: 1150, halfH: 720,
      relic: { x: 0, y: 0, zoneRadius: 175 },
      ...standardSetup(1150, 180),
      obstacles: mirrorXY([
        { x: 330, y: 210, r: 40 }, { x: 640, y: 390, r: 54 }, { x: 600, y: 120, r: 34 }, { x: 860, y: 260, r: 44 },
      ]).map((o) => ({ ...o, kind: 'stone' })),
      terrain: mirrorXY([
        { type: 'mist', x: 420, y: 330, r: 175 }, { type: 'mist', x: 0, y: 330, r: 150 }, { type: 'mist', x: 780, y: 0, r: 120 },
      ]).filter((t, i, a) => a.findIndex((u) => u.x === t.x && u.y === t.y) === i),
      mechanic: { type: 'mist' },
    },
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'verdant',
    name: 'Rootbound Wilds',
    arenaName: 'The Heartwood Grove',
    faction: 'rootbound',
    homeChampion: 'thorne',
    playable: true,
    blurb: 'An endless living canopy that grows around every ruin.',
    lore:
      'Nothing in the Wilds is ever finished: a path closes behind you, a wall grows a door, a ruin becomes a root-cellar. The Rootbound Wardens believe the Core is a seed and the Fracture its sprouting. ' +
      'They are not sure yet whether that is good news.',
    intro:
      'Giant roots wall the Heartwood Grove; the Relic floats where a great tree once stood. Brambles creep. Blossoms heal. The grove has an opinion about who deserves which.',
    mechanicName: 'Overgrowth',
    mechanicSummary: 'Brambles slow everyone who crosses them; glowing blooms near the Relic heal whoever stands on them. Control the blooms, route around the thorns.',
    environment: [
      'A ruined gatehouse has grown a canopy of its own. Birds nest in the portcullis.',
      'Every bloom faces the Relic, as if waiting for it to speak.',
      'The roots here are older than the Fracture. They have been holding the world together.',
    ],
    theme: {
      id: 'verdant', shape: 'ragged',
      void: ['#08200f', '#04120a', '#020805'], floor: ['#1f3b24', '#2a4d2f', '#1b3320'], rim: ['#4a3a22', '#a9d86b'], glow: '#8cf2a0', accent: '#5fcf7a',
      look: 'Mossy forest floor with exposed giant roots, ancient tree trunks as obstacles, thorny bramble thickets, glowing pink-green bloom pads, drifting spores and leaf motes, ruined stone half-swallowed by vines.',
    },
    arena: {
      id: 'heartwood', name: 'The Heartwood Grove', halfW: 1200, halfH: 760,
      relic: { x: 0, y: 0, zoneRadius: 180 },
      ...standardSetup(1200, 180),
      obstacles: mirrorXY([
        { x: 330, y: 150, r: 52 }, { x: 330, y: 470, r: 66 }, { x: 640, y: 300, r: 60 }, { x: 700, y: 560, r: 50 },
        { x: 120, y: 560, r: 48 }, { x: 920, y: 170, r: 46 }, { x: 560, y: 0, r: 40 },
      ]).map((o) => ({ ...o, kind: 'tree' })),
      terrain: [
        ...mirrorXY([{ type: 'bramble', x: 470, y: 250, r: 135 }, { type: 'bramble', x: 860, y: 400, r: 110 }]),
        ...mirrorX([{ type: 'bloom', x: 0, y: -300, r: 95 }, { type: 'bloom', x: 0, y: 300, r: 95 }]),
      ],
      mechanic: { type: 'overgrowth' },
    },
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'cinderfall',
    name: 'Cinderfall Expanse',
    arenaName: 'The Emberforge Causeway',
    faction: 'ember',
    homeChampion: 'sorrel',
    playable: true,
    blurb: 'Basalt plains and rivers of slow fire.',
    lore:
      'The Expanse was a prosperous glass-works until the Fracture cracked the ground and let the deep fire up. The Ember Concord took the molten rivers as a sign: ' +
      'forge the Core into a weapon and the quarrel ends. Everything here is warm. Most of it is hot enough to kill you.',
    intro:
      'A basalt causeway crosses a field of lava pools; the Relic floats over a cooling slag-glass dais. Pools of molten stone cut the straight road in half.',
    mechanicName: 'Molten Pools',
    mechanicSummary: 'Lava pools scorch any champion who steps in them. They cut the direct lanes, so fights funnel along the causeway edges.',
    environment: [
      'The lava never quite stops moving. The glass-workers\' kilns still glow, unattended.',
      'Arrows lie fused into the basalt, each one pointing back at the Relic.',
      'Ash falls like snow, and like snow it hides what is underneath.',
    ],
    theme: {
      id: 'cinderfall', shape: 'chamfer',
      void: ['#2a0c08', '#150605', '#070202'], floor: ['#2b2220', '#3a2c28', '#241b19'], rim: ['#5a2412', '#ff8a4c'], glow: '#ff9b47', accent: '#ff8a4c',
      look: 'Dark basalt plates with glowing orange cracks, bubbling lava pools with bright rims, black glass obsidian shards as obstacles, falling ash and rising embers, dim red sky.',
    },
    arena: {
      id: 'emberforge', name: 'The Emberforge Causeway', halfW: 1150, halfH: 720,
      relic: { x: 0, y: 0, zoneRadius: 175 },
      ...standardSetup(1150, 180),
      obstacles: mirrorXY([
        { x: 300, y: 240, r: 44 }, { x: 640, y: 210, r: 52 }, { x: 860, y: 420, r: 56 }, { x: 150, y: 520, r: 40 },
      ]).map((o) => ({ ...o, kind: 'basalt' })),
      terrain: [
        ...mirrorX([{ type: 'lava', x: 480, y: 0, r: 115, dps: 48 }]),
        ...mirrorXY([{ type: 'lava', x: 0, y: 335, r: 100, dps: 48 }, { type: 'lava', x: 780, y: 330, r: 85, dps: 48 }]),
      ].filter((t, i, a) => a.findIndex((u) => u.x === t.x && u.y === t.y) === i),
      mechanic: { type: 'molten' },
    },
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'stormcrown',
    name: 'Stormcrown Peaks',
    arenaName: 'The Thunderspire Crown',
    faction: 'tempest',
    homeChampion: 'zephyra',
    playable: true,
    blurb: 'Floating spires wrapped in permanent lightning.',
    lore:
      'The Stormcrown spires drifted free of the ground at the Fracture and have been climbing ever since. The Tempest Conclave studies the lightning that wraps them — ' +
      'they say it is the Core thinking out loud. The lightning, for its part, does not care who is standing where.',
    intro:
      'A compact island of storm-glass and spire-stone, ringed by thunderheads. The Relic crackles. So does the sky.',
    mechanicName: 'Lightning Storm',
    mechanicSummary: 'Lightning strikes random spots every few seconds, shown by a bright warning ring first. Anyone caught is hurt and stunned — friend and foe alike.',
    environment: [
      'Chains of lightning arc between the spires with a sound like a distant choir.',
      'The Conclave\'s instruments hang from the rails, still recording the last thunderclap.',
      'The wind pushes toward the Relic. It has done so since the Fracture.',
    ],
    theme: {
      id: 'stormcrown', shape: 'chamfer',
      void: ['#0b1730', '#060d1e', '#02050e'], floor: ['#26364f', '#314563', '#212f46'], rim: ['#3d5a7d', '#8fdcff'], glow: '#8fdcff', accent: '#59c8ff',
      look: 'Compact floating island of blue-grey storm-glass tiles in a roiling thundercloud sky, tall crystal spires, lightning flickering in the background, wind streaks, glowing conduit lines to the Relic.',
    },
    arena: {
      id: 'thunderspire', name: 'The Thunderspire Crown', halfW: 1050, halfH: 680,
      relic: { x: 0, y: 0, zoneRadius: 170 },
      ...standardSetup(1050, 160),
      obstacles: mirrorXY([
        { x: 300, y: 180, r: 38 }, { x: 560, y: 360, r: 46 }, { x: 560, y: 60, r: 34 }, { x: 0, y: 330, r: 42 },
      ]).map((o) => ({ ...o, kind: 'spire' })),
      terrain: [],
      mechanic: { type: 'storm', interval: 5.2, first: 9, delay: 1.3, radius: 92, damage: 85, stun: 0.7 },
    },
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'stillwater',
    name: 'Stillwater Deep',
    arenaName: 'The Hymn Reef',
    faction: 'choir',
    homeChampion: 'ilyra',
    playable: true,
    blurb: 'A sunken realm of glass seas and singing tides.',
    lore:
      'Stillwater Deep lies beneath a sea so clear that its sky is visible from the seabed. The Choir of Still Water sings the tides into order; since the Fracture, the tides sing back. ' +
      'Currents now wander the reef, carrying the unwary in slow, patient circles.',
    intro:
      'Coral spires rise around a sunken amphitheatre; the Relic hangs in a column of light that reaches the surface. The water is moving, and it has a direction.',
    mechanicName: 'Tidal Currents',
    mechanicSummary: 'Swirling currents carry champions around the reef, and straight tide-streams drag them along the flanks. Use them to rotate — or fight the drift.',
    environment: [
      'Whale-song carries through the water, three notes long, repeating.',
      'The coral grows in the shape of a choir, every figure turned toward the Relic.',
      'Light from the surface comes down in shafts, and the Relic answers it.',
    ],
    theme: {
      id: 'stillwater', shape: 'round',
      void: ['#03203a', '#021426', '#010911'], floor: ['#14485a', '#1a5a6e', '#113f50'], rim: ['#1d6b78', '#8ff5ea'], glow: '#8ff5ea', accent: '#4fe0d2',
      look: 'Sunken amphitheatre of teal sand and glass with pink and violet coral as obstacles, light shafts from above, caustic ripples, swirling current arrows and bubbles, drifting plankton.',
    },
    arena: {
      id: 'hymnreef', name: 'The Hymn Reef', halfW: 1150, halfH: 740,
      relic: { x: 0, y: 0, zoneRadius: 190 },
      ...standardSetup(1150, 180),
      obstacles: rotate180([
        { x: 300, y: -250 }, { x: 600, y: -380 }, { x: 640, y: 120 }, { x: 860, y: -200 },
      ].map((o, i) => ({ ...o, r: [44, 56, 40, 48][i] }))).map((o) => ({ ...o, kind: 'coral' })),
      terrain: rotate180([
        { type: 'current', x: -450, y: 40, r: 210, swirl: 1, speed: 105 },
        { type: 'current', x: 0, y: -335, r: 160, vx: 1, vy: 0, speed: 95 },
      ]),
      mechanic: { type: 'tides' },
    },
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'ironhold',
    name: 'Ironhold Deeps',
    arenaName: 'The Hearthforge Foundry',
    faction: 'ironhold',
    homeChampion: 'dunmar',
    playable: true,
    blurb: 'Forge-cities carved into the roots of the world.',
    lore:
      'Ironhold is a city that was never meant to be seen: furnaces stacked under furnaces, bellows the size of cathedrals. Its Bastion holds that whoever can hold the Core, owns it, ' +
      'and has fortified the foundry around a Relic like a besieged king. The forge vents have not been cleaned since the Fracture.',
    intro:
      'Iron walls and anvil-pillars choke the Foundry floor; the Relic floats above a cold forge-heart. Steam vents hiss, and then they do not.',
    mechanicName: 'Forge Vents',
    mechanicSummary: 'Four vents erupt on a rhythm — a glowing ring warns you first — blasting everyone nearby with fire and throwing them back. Dense walls make the fighting close and tight.',
    environment: [
      'Every hammer in the foundry has stopped mid-swing. The anvils are still warm.',
      'A banner of the Ironhold Bastion hangs from a crane: "We Hold."',
      'Somewhere below, bellows breathe in a slow rhythm that matches nothing alive.',
    ],
    theme: {
      id: 'ironhold', shape: 'rect',
      void: ['#1a1410', '#0f0b08', '#050302'], floor: ['#34302d', '#413b37', '#2c2825'], rim: ['#6b4a2a', '#ffad6b'], glow: '#ffad6b', accent: '#c97a4a',
      look: 'Riveted iron-plate foundry floor with grated vents, glowing heat seams, anvil and column obstacles, chains and gears on the walls, steam, sparks, dim orange furnace light.',
    },
    arena: {
      id: 'hearthforge', name: 'The Hearthforge Foundry', halfW: 1100, halfH: 700,
      relic: { x: 0, y: 0, zoneRadius: 165 },
      ...standardSetup(1100, 170),
      obstacles: mirrorXY([
        { x: 250, y: 200, r: 40 }, { x: 250, y: 290, r: 40 }, { x: 250, y: 380, r: 40 },
        { x: 520, y: 470, r: 40 }, { x: 600, y: 470, r: 40 }, { x: 520, y: 170, r: 44 },
        { x: 760, y: 250, r: 46 }, { x: 0, y: 470, r: 50 }, { x: 80, y: 470, r: 40 },
      ]).map((o) => ({ ...o, kind: 'anvil' })),
      terrain: mirrorXY([
        { type: 'vent', x: 360, y: 0, r: 90 }, { type: 'vent', x: 0, y: 285, r: 92 },
      ]).filter((t, i, a) => a.findIndex((u) => u.x === t.x && u.y === t.y) === i),
      mechanic: { type: 'vents', interval: 9, first: 12, delay: 1.5, damage: 70, knock: 170 },
    },
  },
];

export const REALM_IDS = REALMS.map((r) => r.id);
export const DEFAULT_REALM_ID = 'dawnspire';

export function getRealm(id) {
  return REALMS.find((r) => r.id === id) || REALMS.find((r) => r.id === DEFAULT_REALM_ID);
}
