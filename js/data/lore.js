/**
 * World lore: realms, factions and chapter text. Pure data used by the
 * codex, the arena introduction and loading tips.
 */

export const GAME_TITLE = 'Legends of the Eternal Realm';
export const CHAPTER_TITLE = 'Chapter I: First Awakening';

export const STORY_INTRO =
  'The Eternal Realm is seven worlds braided around a single heart of light: the Eternal Core. ' +
  'Then came the First Fracture. The Core cracked, the realms drifted, and the seven factions ' +
  'began to quarrel over what should be done with the power spilling from the wound.';

export const REALMS = [
  { id: 'dawnspire', name: 'Dawnspire Reach', playable: true, blurb: 'Sunlit highlands crowned by the Observatory of First Light. Chapter I begins here.' },
  { id: 'moonveil', name: 'Moonveil Marches', playable: false, blurb: 'Mist-bound forests where the moon never fully sets.' },
  { id: 'verdant', name: 'Rootbound Wilds', playable: false, blurb: 'An endless living canopy that grows around every ruin.' },
  { id: 'cinderfall', name: 'Cinderfall Expanse', playable: false, blurb: 'Basalt plains and rivers of slow fire.' },
  { id: 'stormcrown', name: 'Stormcrown Peaks', playable: false, blurb: 'Floating spires wrapped in permanent lightning.' },
  { id: 'stillwater', name: 'Stillwater Deep', playable: false, blurb: 'A sunken realm of glass seas and singing tides.' },
  { id: 'ironhold', name: 'Ironhold Deeps', playable: false, blurb: 'Forge-cities carved into the roots of the world.' },
];

export const FACTIONS = [
  { id: 'dawn', name: 'Dawn Vigil', realm: 'Dawnspire Reach', creed: 'Seal the Core and guard it forever.', color: '#f2c14e' },
  { id: 'moonveil', name: 'Moonveil Circle', realm: 'Moonveil Marches', creed: 'Hide the Core\'s power where no one can find it.', color: '#9b7dff' },
  { id: 'rootbound', name: 'Rootbound Wardens', realm: 'Rootbound Wilds', creed: 'Let the Core heal the world, slowly and naturally.', color: '#5fcf7a' },
  { id: 'ember', name: 'Ember Concord', realm: 'Cinderfall Expanse', creed: 'Forge the Core into a weapon strong enough to end the quarrel.', color: '#ff8a4c' },
  { id: 'tempest', name: 'Tempest Conclave', realm: 'Stormcrown Peaks', creed: 'Study it first. Understand before acting.', color: '#59c8ff' },
  { id: 'choir', name: 'Choir of Still Water', realm: 'Stillwater Deep', creed: 'Sing the Core back to harmony.', color: '#4fe0d2' },
  { id: 'ironhold', name: 'Ironhold Bastion', realm: 'Ironhold Deeps', creed: 'Whoever can hold it, owns it.', color: '#c97a4a' },
];

export const ANTAGONIST = {
  name: 'The Hollow Court',
  blurb:
    'Not a faction but a wound: those who touched the Fracture and were emptied by it. ' +
    'The Hollow Court drains Relics for the cold, empty power they leak, and every realm now has them.',
  color: '#ff5a76',
};

export const ARENA_INFO = {
  name: 'Observatory of First Light',
  mode: 'Astral Relic — Capture and Defend',
  realm: 'Dawnspire Reach',
  intro:
    'An Astral Relic — a shard of the Eternal Core — hovers above the shattered orrery. ' +
    'Attune it to your side before the Hollow Court drains it dry. Stand inside the Relic circle to attune; ' +
    'if both sides stand in it the Relic is contested and nothing moves. Defeating champions only buys you time and space: the Relic decides the match.',
  objectives: [
    'Stand in the golden circle with no enemy inside it to attune the Relic. More allies inside means faster attunement.',
    'Enemy champions alone in the circle drain your attunement. Contest them, defend the circle, or push them out.',
    'Reach 100% attunement to win. When time runs out, the side with greater attunement wins.',
    'Fallen champions respawn at their ward fountain after a short delay; wards scorch intruders.',
  ],
};

export const LOADING_TIPS = [
  'Kills do not win the match — the Relic does. Fight for the circle.',
  'Both teams in the circle? Contested. Nobody attunes until one side clears it.',
  'Ward fountains heal friends and burn enemies. Retreat when you are low.',
  'Shields absorb damage before health and expire after a few seconds.',
  'Crowd control — stuns, roots and slows — wins fights the numbers say you lose.',
  'Cosmetics are purely visual. Nothing you unlock changes combat.',
];

export const ENVIRONMENT_STORIES = [
  'A cracked orrery still turns, tracing the orbits of worlds that no longer align.',
  'Dawn Vigil banners hang torn from the colonnade. Someone repaired them anyway.',
  'Golden fault lines — the First Fracture — run through the floor like frozen lightning.',
];
