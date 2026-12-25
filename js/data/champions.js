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
    stats: { maxHp: 1000, speed: 205, radius: 21, regen: 4 },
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
    stats: { maxHp: 860, speed: 265, radius: 17, regen: 4 },
    ratings: { offense: 5, defense: 1, mobility: 5, control: 2 },
    basic: { name: 'Crescent Dagger', type: 'melee', damage: 41, cooldown: 0.42, range: 64, arc: 1.9 },
    abilities: {
      a1: {
        id: 'nyriel_crescent', name: 'Crescent Throw', icon: '☾', cooldown: 4.5, aim: 'dir', range: 560,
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

  sorrel: {
    id: 'sorrel',
    name: 'Sorrel',
    title: 'Cinder Marksman',
    role: 'Ranged Damage',
    faction: 'Ember Concord',
    difficulty: 3,
    palette: { primary: '#ff8a4c', secondary: '#ffe2b8', dark: '#6b2a0e', glow: '#ffb070' },
    enemyAlias: 'Ashen Sniper',
    tagline: 'Every arrow is a small sunrise.',
    lore:
      'Sorrel Vance forged her first arrow from the embers of a burning Cinderfall bridge and has not missed a debt since. ' +
      'The Ember Concord believes the Core should be hammered into a weapon strong enough to end the quarrel — Sorrel simply wants to be the one aiming it.',
    identity: 'The longest reach and highest sustained damage in the roster. Burns, snares and a devastating ultimate, but fragile when caught.',
    stats: { maxHp: 790, speed: 220, radius: 18, regen: 4 },
    ratings: { offense: 5, defense: 1, mobility: 3, control: 2 },
    basic: { name: 'Ember Shot', type: 'ranged', damage: 40, cooldown: 0.6, range: 540, speed: 950, radius: 8, style: 'ember', effects: { burn: { time: 2, dps: 9 } } },
    abilities: {
      a1: {
        id: 'sorrel_pierce', name: 'Piercing Cinderbolt', icon: '➳', cooldown: 6, aim: 'dir', range: 780,
        desc: 'Loose a white-hot arrow that pierces every enemy in a long line and sets them alight.',
      },
      a2: {
        id: 'sorrel_trap', name: 'Smouldering Snare', icon: '✺', cooldown: 9, aim: 'point', range: 380,
        desc: 'Plant a hidden ember trap for 8s. The first enemy to step on it is rooted for 1.5s, burned and wounded.',
      },
      a3: {
        id: 'sorrel_dash', name: 'Flare Dash', icon: '⇝', cooldown: 8, aim: 'dir', range: 260,
        desc: 'Dash in the aimed direction, leaving a patch of flame behind and sprinting 25% faster for 1.5s.',
      },
      ult: {
        id: 'sorrel_salvo', name: 'Pyre Salvo', icon: '☄', cooldown: 55, aim: 'point', range: 600,
        desc: 'Call down a barrage: after a short warning a huge area is blasted, then scorched and slowed for 2.5s.',
      },
    },
  },

  zephyra: {
    id: 'zephyra',
    name: 'Zephyra',
    title: 'Stormbinder',
    role: 'Elemental Mage',
    faction: 'Tempest Conclave',
    difficulty: 4,
    palette: { primary: '#59c8ff', secondary: '#e2f6ff', dark: '#12446b', glow: '#8fdcff' },
    enemyAlias: 'Hollow Tempest',
    tagline: 'Understanding is just lightning, slowed down.',
    lore:
      'Zephyra Voss climbed the Stormcrown spires to study the Core\'s echo in the thunderheads and came back able to braid frost, lightning and flame into a single sentence. ' +
      'The Tempest Conclave insists on studying the Core before touching it; Zephyra has simply already started.',
    identity: 'Elemental combos: frost chills, chilled foes take amplified lightning, shocked foes take amplified fire. Rewards ordered casting.',
    stats: { maxHp: 760, speed: 210, radius: 18, regen: 3 },
    ratings: { offense: 4, defense: 1, mobility: 2, control: 4 },
    basic: { name: 'Arc Bolt', type: 'ranged', damage: 34, cooldown: 0.7, range: 480, speed: 780, radius: 9, style: 'orb' },
    abilities: {
      a1: {
        id: 'zephyra_frost', name: 'Rime Lattice', icon: '❄', cooldown: 8, aim: 'point', range: 440,
        desc: 'Freeze the ground: after a beat a lattice of ice damages and slows enemies and leaves them Chilled for 4s.',
      },
      a2: {
        id: 'zephyra_chain', name: 'Chain Lightning', icon: '⚡', cooldown: 7, aim: 'dir', range: 520,
        desc: 'Lightning leaps between up to 3 enemies. Chilled foes take 50% more damage; every victim is left Shocked.',
      },
      a3: {
        id: 'zephyra_flame', name: 'Cinder Burst', icon: '✸', cooldown: 9, aim: 'point', range: 380,
        desc: 'Detonate a fireball after a short warning. Shocked foes take 50% more damage; all are ignited.',
      },
      ult: {
        id: 'zephyra_tempest', name: 'Tempest Crown', icon: '🌩', cooldown: 65, aim: 'point', range: 460,
        desc: 'Summon a storm cell for 5s: it stuns on arrival, then slows and electrocutes everyone beneath it.',
      },
    },
  },

  ilyra: {
    id: 'ilyra',
    name: 'Ilyra',
    title: 'Tidesinger',
    role: 'Support',
    faction: 'Choir of Still Water',
    difficulty: 3,
    palette: { primary: '#4fe0d2', secondary: '#dffcf8', dark: '#0f5a63', glow: '#8ff5ea' },
    enemyAlias: 'Drowned Cantor',
    tagline: 'Every wound is a verse waiting to be finished.',
    lore:
      'Ilyra was the youngest voice in the Choir of Still Water when the Fracture silenced the Deep. She sings the tide back into the broken ' +
      'and believes the Core can only be mended by harmony — which is why she will not let her friends fall silent.',
    identity: 'Heals and shields allies, pulls enemies out of position, and can revive a fallen friend on the spot.',
    stats: { maxHp: 820, speed: 215, radius: 18, regen: 5 },
    ratings: { offense: 2, defense: 3, mobility: 3, control: 3 },
    basic: { name: 'Tidal Lance', type: 'ranged', damage: 28, cooldown: 0.8, range: 450, speed: 680, radius: 10, style: 'droplet', healAlly: 26 },
    abilities: {
      a1: {
        id: 'ilyra_mend', name: 'Lifetide Verse', icon: '♪', cooldown: 8, aim: 'point', range: 480,
        desc: 'Heal the ally nearest your aim (yourself if none is near) and wash them with healing for 4s.',
      },
      a2: {
        id: 'ilyra_riptide', name: 'Riptide Pull', icon: '〜', cooldown: 10, aim: 'dir', range: 520,
        desc: 'Send a riptide that wounds the first enemy it meets, drags them to you and slows them.',
      },
      a3: {
        id: 'ilyra_wave', name: 'Shield Wave', icon: '◠', cooldown: 12, aim: 'self', range: 260,
        desc: 'A tidal ring shields nearby allies for 4s and speeds them up; enemies are shoved back and slowed.',
      },
      ult: {
        id: 'ilyra_choir', name: 'Choir of the Deep', icon: '❂', cooldown: 70, aim: 'self', range: 340,
        desc: 'Revive the fallen ally closest to respawning, right where you stand, and bathe the area in a healing hymn for 5.5s.',
      },
    },
  },

  dunmar: {
    id: 'dunmar',
    name: 'Dunmar',
    title: 'Hearthforged Colossus',
    role: 'Heavy Frontline',
    faction: 'Ironhold Bastion',
    difficulty: 1,
    palette: { primary: '#c97a4a', secondary: '#ffd9b0', dark: '#4a2410', glow: '#ffad6b' },
    enemyAlias: 'Slagbound Colossus',
    tagline: 'Hit me again. I am still warming up.',
    lore:
      'Dunmar Holdfast is more forge than man: a clockwork of iron plates around a furnace heart that has not gone cold since the First Fracture. ' +
      'The Ironhold Bastion\'s creed is simple — whoever can hold the Core owns it — and nobody holds ground like Dunmar.',
    identity: 'The tankiest champion. Each hit he takes tempers his plating (up to 5 stacks of damage reduction); grapples and leaps drag the fight to him.',
    stats: { maxHp: 1180, speed: 190, radius: 25, regen: 4 },
    ratings: { offense: 3, defense: 5, mobility: 1, control: 4 },
    passive: { id: 'temper', name: 'Tempered Plate', desc: 'Every hit taken adds a stack (max 5) of 4% damage reduction for 5s.' },
    basic: { name: 'Forgehammer', type: 'melee', damage: 58, cooldown: 0.95, range: 90, arc: 2.0 },
    abilities: {
      a1: {
        id: 'dunmar_slam', name: 'Anvil Slam', icon: '⚒', cooldown: 9, aim: 'self', range: 190,
        desc: 'Smash the ground: damages, briefly stuns and slows every enemy around you.',
      },
      a2: {
        id: 'dunmar_chain', name: 'Grapple Chain', icon: '⛓', cooldown: 10, aim: 'dir', range: 470,
        desc: 'Hurl a chain that hooks the first enemy, yanks them to your feet and rattles them with a short stun.',
      },
      a3: {
        id: 'dunmar_bulwark', name: 'Forgeheart Bulwark', icon: '♜', cooldown: 12, aim: 'self', range: 0,
        desc: 'Stoke the furnace for 4s: 35% damage reduction, a 150 shield and a surge of speed.',
      },
      ult: {
        id: 'dunmar_descent', name: 'Anvil Descent', icon: '⬇', cooldown: 60, aim: 'point', range: 460,
        desc: 'Leap to the target point (untouchable in the air) and crash down, damaging and stunning everything beneath you.',
      },
    },
  },
};

export const PLAYABLE_IDS = Object.keys(CHAMPIONS);

export function getChampion(id) {
  const c = CHAMPIONS[id];
  if (!c) throw new Error(`Unknown champion: ${id}`);
  return c;
}
