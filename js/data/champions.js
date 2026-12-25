/**
 * Champion definitions.
 *
 * Playable champions are pure data: stats, basic attack and four ability
 * descriptors. The behaviour of each ability lives in `game/abilities.js`,
 * keyed by the ability `id`. To add a champion: add an entry here, implement
 * its ability ids in abilities.js, add AI hints in game/ai.js and a drawing
 * routine in render/champion-art.js.
 *
 * Slots: `basic`, `a1`, `a2`, `a3`, `ult`.
 */

export const ABILITY_SLOTS = ['a1', 'a2', 'a3', 'ult'];

export const CHAMPIONS = {
  auren: {
    id: 'auren',
    name: 'Auren',
    title: 'Dawnwarden',
    role: 'Guardian',
    faction: 'Dawn Vigil',
    difficulty: 1,
    palette: { primary: '#f2c14e', secondary: '#fff1c1', dark: '#7a5412', glow: '#ffd978' },
    enemyAlias: 'Hollowed Dawnguard',
    tagline: 'The sun does not kneel.',
    lore:
      'Last captain of the Dawnspire garrison, Auren held the Observatory stairs for nine days after the First Fracture. ' +
      'When the light failed everywhere else, the dawn kept burning in his shield. He believes the Eternal Core must be sealed and guarded, never wielded.',
    identity: 'Shields allies, stuns on contact and holds the Relic like an anvil. Low damage, enormous staying power.',
    stats: { maxHp: 1150, speed: 205, radius: 21, regen: 5 },
    ratings: { offense: 2, defense: 5, mobility: 2, control: 4 },
    basic: { name: 'Dawnblade Strike', type: 'melee', damage: 46, cooldown: 0.68, range: 82, arc: 2.3 },
    abilities: {
      a1: {
        id: 'auren_aegis', name: 'Aegis of Morning', icon: '🛡', cooldown: 11, aim: 'self', range: 230,
        desc: 'Wrap yourself and nearby allies in radiant shields for 4s (you receive a stronger one).',
      },
      a2: {
        id: 'auren_bash', name: 'Shield Bash', icon: '⚔', cooldown: 8, aim: 'dir', range: 230,
        desc: 'Charge forward, damaging and stunning every enemy you crash into.',
      },
      a3: {
        id: 'auren_pulse', name: 'Sunbrand Pulse', icon: '☀', cooldown: 9, aim: 'self', range: 175,
        desc: 'Detonate a ring of sunfire: damages, knocks back and slows nearby enemies.',
      },
      ult: {
        id: 'auren_bastion', name: 'Daybreak Bastion', icon: '✹', cooldown: 55, aim: 'self', range: 320,
        desc: 'Become a bastion for 6s: heavy damage reduction, cleanses and shields allies, and a sunfire aura scorches foes.',
      },
    },
  },

  nyriel: {
    id: 'nyriel',
    name: 'Nyriel',
    title: 'Moonlit Edge',
    role: 'Assassin',
    faction: 'Moonveil Circle',
    difficulty: 3,
    palette: { primary: '#9b7dff', secondary: '#e7ddff', dark: '#2c1e63', glow: '#b9a2ff' },
    enemyAlias: 'Gloam Stalker',
    tagline: 'Silver is quieter than steel.',
    lore:
      'A courier of the Moonveil Circle who walks the seams between realms. Nyriel survived the Fracture because she was standing in the one place light could not reach. ' +
      'She believes the Core\'s power is safest when no one knows where it lies — and she is very good at making things disappear.',
    identity: 'Fast, fragile and lethal. Blinks in, bursts a target down, vanishes. Punishes the careless.',
    stats: { maxHp: 780, speed: 265, radius: 17, regen: 3 },
    ratings: { offense: 5, defense: 1, mobility: 5, control: 2 },
    basic: { name: 'Crescent Dagger', type: 'melee', damage: 36, cooldown: 0.42, range: 62, arc: 1.9 },
    abilities: {
      a1: {
        id: 'nyriel_crescent', name: 'Crescent Throw', icon: '☾', cooldown: 5, aim: 'dir', range: 560,
        desc: 'Hurl a piercing moonblade that wounds and slows every enemy it cuts through.',
      },
      a2: {
        id: 'nyriel_step', name: 'Lunar Step', icon: '➶', cooldown: 7, aim: 'dir', range: 300,
        desc: 'Blink forward. Your next basic attack within 4s deals 60% bonus damage.',
      },
      a3: {
        id: 'nyriel_veil', name: 'Veil of Shadows', icon: '◐', cooldown: 12, aim: 'self', range: 0,
        desc: 'Fade from sight for 2.5s and run 30% faster. Attacking or casting damage abilities breaks the veil.',
      },
      ult: {
        id: 'nyriel_eclipse', name: 'Eclipse Barrage', icon: '✦', cooldown: 55, aim: 'dir', range: 560,
        desc: 'Teleport to the nearest enemy champion and unleash six untouchable strikes in a blur of moonlight.',
      },
    },
  },

  thorne: {
    id: 'thorne',
    name: 'Thorne',
    title: 'Rootbound Keeper',
    role: 'Warden',
    faction: 'Rootbound Wardens',
    difficulty: 2,
    palette: { primary: '#5fcf7a', secondary: '#d6ffc9', dark: '#1d5a31', glow: '#8cf2a0' },
    enemyAlias: 'Blightroot Seer',
    tagline: 'The forest remembers what stone forgets.',
    lore:
      'Thorne tends the last living grove in Dawnspire Reach, rooted — quite literally — to the soil of the Observatory courtyard. ' +
      'He believes the Core can be healed rather than sealed, if only the realms would stop tearing at it.',
    identity: 'Controls the field with roots and briars, mends allies and turns the Relic zone into a garden of thorns.',
    stats: { maxHp: 940, speed: 220, radius: 20, regen: 6 },
    ratings: { offense: 3, defense: 3, mobility: 2, control: 5 },
    basic: { name: 'Thorn Bolt', type: 'ranged', damage: 33, cooldown: 0.74, range: 400, speed: 640, radius: 9 },
    abilities: {
      a1: {
        id: 'thorne_roots', name: 'Entangling Roots', icon: '⚘', cooldown: 9, aim: 'point', range: 480,
        desc: 'Mark the ground. After a short delay roots erupt, damaging and rooting enemies for 1.6s.',
      },
      a2: {
        id: 'thorne_mend', name: 'Verdant Mending', icon: '✚', cooldown: 12, aim: 'self', range: 250,
        desc: 'Heal yourself and nearby allies, then keep healing them over 4s.',
      },
      a3: {
        id: 'thorne_briar', name: 'Briarfield', icon: '❋', cooldown: 11, aim: 'point', range: 420,
        desc: 'Grow a thicket for 5s that slows and slowly shreds enemies inside it.',
      },
      ult: {
        id: 'thorne_grove', name: 'Heart of the Grove', icon: '❦', cooldown: 65, aim: 'self', range: 300,
        desc: 'Awaken a grove for 6s: allies regenerate rapidly, enemies are briefly rooted, then slowed and scourged.',
      },
    },
  },
};

export const PLAYABLE_IDS = Object.keys(CHAMPIONS);

/**
 * Documented designs for the four champions that are NOT playable in the
 * first release. They are shown in the roster screen as "Awakening Soon" and
 * must never be offered for selection.
 */
export const FUTURE_CHAMPIONS = [
  {
    id: 'sorrel',
    name: 'Sorrel Vance',
    title: 'Cinder Marksman',
    role: 'Ranged Damage',
    faction: 'Ember Concord',
    color: '#ff8a4c',
    concept: 'A scorched-earth sharpshooter who forges every arrow from the embers of a broken realm.',
    kit: 'Long-range piercing shots, a smouldering trap, a fire-dash retreat and a heavy ultimate "Pyre Salvo" that rains arrows over a huge area.',
  },
  {
    id: 'zephyra',
    name: 'Zephyra Voss',
    title: 'Stormbinder',
    role: 'Elemental Mage',
    faction: 'Tempest Conclave',
    color: '#59c8ff',
    concept: 'A scholar who braids lightning, frost and flame into layered spells; each element primes the next.',
    kit: 'Elemental combo system (chill → shock → ignite), chain lightning, an ice lattice and the ultimate "Tempest Crown" storm cell.',
  },
  {
    id: 'ilyra',
    name: 'Ilyra',
    title: 'Tidesinger',
    role: 'Support',
    faction: 'Choir of Still Water',
    color: '#4fe0d2',
    concept: 'A hymn-weaver who keeps allies afloat with tidal shields, currents and a soothing, slowing song.',
    kit: 'Tether-heal, riptide pull, shield wave and the ultimate "Choir of the Deep" that revives a fallen ally in place.',
  },
  {
    id: 'dunmar',
    name: 'Dunmar Holdfast',
    title: 'Hearthforged Colossus',
    role: 'Heavy Frontline',
    faction: 'Ironhold Bastion',
    color: '#c97a4a',
    concept: 'A walking fortress of forge-iron who turns every blow he takes into momentum.',
    kit: 'Armor-stacking passive, ground-slam shockwave, grapple chain, and the ultimate "Anvil Descent" leap-slam.',
  },
];

export function getChampion(id) {
  const c = CHAMPIONS[id];
  if (!c) throw new Error(`Unknown champion: ${id}`);
  return c;
}
