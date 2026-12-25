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

export { REALMS } from './realms.js';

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

export const MODE_NAME = 'Astral Relic — Capture and Defend';

/** Rules shown on every arena introduction; each realm adds its own mechanic line. */
export const BASE_OBJECTIVES = [
  'Stand in the glowing circle with no enemy inside it to attune the Relic. More allies inside means faster attunement.',
  'Enemy champions alone in the circle drain your attunement. Contest them, defend the circle, or push them out.',
  'Reach 100% attunement to win. At timeout, greater attunement wins; ties are broken by kills, then damage.',
  'Fallen champions respawn at their ward fountain after a short delay; wards scorch intruders and heal friends.',
];

/** Builds the intro-screen content for a realm. */
export function arenaIntroFor(realm) {
  return {
    name: realm.arenaName,
    realmName: realm.name,
    story: `${realm.intro} ${realm.environment[Math.floor(Math.random() * realm.environment.length)]}`,
    objectives: [...BASE_OBJECTIVES, `${realm.mechanicName}: ${realm.mechanicSummary}`],
  };
}

export const LOADING_TIPS = [
  'Fight for the Relic: kills only break a tie when time runs out.',
  'Both teams in the circle? Contested. Nobody attunes until one side clears it.',
  'Ward fountains heal friends and burn enemies. Retreat when you are low.',
  'Shields absorb damage before health and expire after a few seconds.',
  'Crowd control — stuns, roots and slows — wins fights the numbers say you lose.',
  'Cosmetics are purely visual. Nothing you unlock changes combat.',
  'Ilyra\'s Choir of the Deep can revive a fallen ally on the spot — save it for a decisive fight.',
  'Dunmar grows tougher with every blow he takes. Do not trade hits with him for free.',
  'Zephyra\'s spells combine: chill a target, then shock it, then burn it for amplified damage.',
  'Each realm has its own hazard. Learn the warning rings and use the terrain.',
];
