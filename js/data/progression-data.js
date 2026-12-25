/**
 * Static progression content: cosmetics, achievements, challenge pool and
 * difficulty presets. Purely data + small predicate functions so the
 * progression system stays generic.
 *
 * `result` objects come from Match#getResult(); `profile` is the save profile.
 */

/* ------------------------------------------------------------------ */
/* Difficulty                                                           */
/* ------------------------------------------------------------------ */

export const DIFFICULTIES = {
  initiate: { id: 'initiate', name: 'Initiate', desc: 'Slower, gentler foes. Ideal for learning.', react: 0.42, aimError: 0.3, damage: 0.8, health: 0.9, abilityRate: 0.55, xp: 0.8 },
  warrior: { id: 'warrior', name: 'Warrior', desc: 'Balanced opposition.', react: 0.28, aimError: 0.16, damage: 1.0, health: 1.0, abilityRate: 0.85, xp: 1.0 },
  legend: { id: 'legend', name: 'Legend', desc: 'Sharp, relentless and a little unfair.', react: 0.17, aimError: 0.07, damage: 1.12, health: 1.12, abilityRate: 1.0, xp: 1.3 },
};

/* ------------------------------------------------------------------ */
/* Cosmetics (visual only: never affect stats)                           */
/* ------------------------------------------------------------------ */

export const COSMETIC_TYPES = {
  skin: 'Champion Tint',
  trail: 'Footstep Trail',
  title: 'Profile Title',
};

export const COSMETICS = [
  { id: 'skin_default', type: 'skin', name: 'Champion Colors', desc: 'Your champion\'s own palette.', color: null, unlock: { kind: 'default' } },
  { id: 'skin_gilded', type: 'skin', name: 'Gilded Dawn', desc: 'Burnished gold armour tint.', color: '#ffd45e', unlock: { kind: 'level', value: 3 } },
  { id: 'skin_umbral', type: 'skin', name: 'Umbral Silver', desc: 'Moonlit silver tint.', color: '#c8d4ff', unlock: { kind: 'level', value: 6 } },
  { id: 'skin_crimson', type: 'skin', name: 'Crimson Oath', desc: 'Deep crimson tint for the victorious.', color: '#ff5d73', unlock: { kind: 'achievement', value: 'first_victory' } },
  { id: 'skin_verdant', type: 'skin', name: 'Verdant Bloom', desc: 'Spring-green tint.', color: '#7dff8e', unlock: { kind: 'mastery', value: 3 } },
  { id: 'skin_azure', type: 'skin', name: 'Azure Tide', desc: 'Cool tidal tint.', color: '#5fd4ff', unlock: { kind: 'level', value: 10 } },

  { id: 'trail_none', type: 'trail', name: 'No Trail', desc: 'Clean footsteps.', color: null, unlock: { kind: 'default' } },
  { id: 'trail_embers', type: 'trail', name: 'Ember Trail', desc: 'Warm sparks follow your steps.', color: '#ff9b47', unlock: { kind: 'level', value: 2 } },
  { id: 'trail_stardust', type: 'trail', name: 'Stardust Trail', desc: 'A glittering wake of astral dust.', color: '#cfe4ff', unlock: { kind: 'achievement', value: 'relic_attuned' } },
  { id: 'trail_petals', type: 'trail', name: 'Petal Trail', desc: 'Drifting blossom petals.', color: '#ffb3d1', unlock: { kind: 'level', value: 8 } },
  { id: 'trail_void', type: 'trail', name: 'Void Wisps', desc: 'Violet wisps for those who held the line.', color: '#b07cff', unlock: { kind: 'achievement', value: 'hold_the_line' } },

  { id: 'title_awakened', type: 'title', name: 'The Awakened', desc: 'Default title.', color: null, unlock: { kind: 'default' } },
  { id: 'title_vanguard', type: 'title', name: 'Dawn Vanguard', desc: 'Reach player level 5.', color: null, unlock: { kind: 'level', value: 5 } },
  { id: 'title_relicbearer', type: 'title', name: 'Relicbearer', desc: 'Attune the Relic.', color: null, unlock: { kind: 'achievement', value: 'relic_attuned' } },
  { id: 'title_unbroken', type: 'title', name: 'The Unbroken', desc: 'Win a match without falling.', color: null, unlock: { kind: 'achievement', value: 'flawless' } },
  { id: 'title_trinity', type: 'title', name: 'Trinity Walker', desc: 'Play a match with three champions.', color: null, unlock: { kind: 'achievement', value: 'awakened_trio' } },
  { id: 'title_sevenfold', type: 'title', name: 'Sevenfold Sworn', desc: 'Play every champion.', color: null, unlock: { kind: 'achievement', value: 'sevenfold' } },
  { id: 'title_realmwalker', type: 'title', name: 'Realm Walker', desc: 'Win in three realms.', color: null, unlock: { kind: 'achievement', value: 'realm_walker' } },
  { id: 'title_eternal', type: 'title', name: 'Eternal Champion', desc: 'Win in all seven realms.', color: null, unlock: { kind: 'achievement', value: 'realm_master' } },
  { id: 'skin_stormglass', type: 'skin', name: 'Stormglass', desc: 'Crackling blue-white tint.', color: '#9fe6ff', unlock: { kind: 'achievement', value: 'realm_walker' } },
  { id: 'trail_tide', type: 'trail', name: 'Tide Foam', desc: 'A wake of sea foam.', color: '#8ff5ea', unlock: { kind: 'achievement', value: 'sevenfold' } },
];

export const DEFAULT_EQUIPPED = { skin: 'skin_default', trail: 'trail_none', title: 'title_awakened' };

export function describeUnlock(unlock) {
  switch (unlock.kind) {
    case 'default': return 'Unlocked by default';
    case 'level': return `Reach player level ${unlock.value}`;
    case 'mastery': return `Reach mastery rank ${unlock.value} with any champion`;
    case 'achievement': {
      const a = ACHIEVEMENTS.find((x) => x.id === unlock.value);
      return `Achievement: ${a ? a.name : unlock.value}`;
    }
    default: return '';
  }
}

/* ------------------------------------------------------------------ */
/* Achievements                                                         */
/* ------------------------------------------------------------------ */

/** `check(profile, result)` is evaluated after each match (profile already updated). */
export const ACHIEVEMENTS = [
  { id: 'first_blood', name: 'First Blood', desc: 'Defeat an enemy champion.', check: (p, r) => r.kills >= 1 || p.stats.kills >= 1 },
  { id: 'first_victory', name: 'First Victory', desc: 'Win a match.', check: (p) => p.stats.wins >= 1 },
  { id: 'relic_attuned', name: 'Attuned', desc: 'Win by fully attuning the Astral Relic.', check: (p, r) => r.won && r.reason === 'relic' },
  { id: 'flawless', name: 'Flawless', desc: 'Win a match without being defeated.', check: (p, r) => r.won && r.deaths === 0 },
  { id: 'hold_the_line', name: 'Hold the Line', desc: 'Spend 20 seconds contesting the Relic in a single match.', check: (p, r) => r.contestSeconds >= 20 },
  { id: 'lifegiver', name: 'Lifegiver', desc: 'Heal or shield 600 health in one match.', check: (p, r) => r.healing >= 600 },
  { id: 'awakened_trio', name: 'Awakened Trio', desc: 'Play a match with each champion.', check: (p) => Object.values(p.mastery).filter((m) => m.matches > 0).length >= 3 },
  { id: 'veteran', name: 'Veteran', desc: 'Play 10 matches.', check: (p) => p.stats.matches >= 10 },
  { id: 'slayer', name: 'Realm Slayer', desc: 'Defeat 25 champions in total.', check: (p) => p.stats.kills >= 25 },
  { id: 'legend_slain', name: 'Legend of Legends', desc: 'Win a match on Legend difficulty.', check: (p, r) => r.won && r.difficulty === 'legend' },
  { id: 'ultimate', name: 'Ultimate Power', desc: 'Cast your ultimate 3 times in one match.', check: (p, r) => r.ultimatesCast >= 3 },
  { id: 'streak3', name: 'On a Roll', desc: 'Win 3 matches in a row.', check: (p) => p.stats.bestStreak >= 3 },
  { id: 'sevenfold', name: 'Sevenfold Oath', desc: 'Play a match with every one of the seven champions.', check: (p) => Object.values(p.mastery).filter((m) => m.matches > 0).length >= 7 },
  { id: 'realm_walker', name: 'Realm Walker', desc: 'Win in three different realms.', check: (p) => Object.values(p.realms || {}).filter((r) => r.wins > 0).length >= 3 },
  { id: 'realm_master', name: 'Master of the Seven', desc: 'Win in all seven realms.', check: (p) => Object.values(p.realms || {}).filter((r) => r.wins > 0).length >= 7 },
  { id: 'resurrection', name: 'Not Today', desc: 'Revive an ally with Ilyra\'s Choir of the Deep.', check: (p, r) => r.revives >= 1 },
  { id: 'unbreakable', name: 'Unbreakable', desc: 'Take 4,000 damage in one match and still win.', check: (p, r) => r.won && r.damageTaken >= 4000 },
];

/* ------------------------------------------------------------------ */
/* Challenges: 3 are picked deterministically per local day             */
/* ------------------------------------------------------------------ */

export const CHALLENGE_POOL = [
  { id: 'ch_win1', name: 'Claim the Relic', desc: 'Win 1 match.', target: 1, xp: 120, metric: (r) => (r.won ? 1 : 0) },
  { id: 'ch_kills8', name: 'Hunt the Hollow', desc: 'Defeat 8 enemy champions.', target: 8, xp: 90, metric: (r) => r.kills },
  { id: 'ch_capture45', name: 'Light the Circle', desc: 'Spend 45 seconds capturing the Relic.', target: 45, xp: 90, metric: (r) => Math.round(r.captureSeconds) },
  { id: 'ch_damage3000', name: 'Edge of Dawn', desc: 'Deal 3,000 damage.', target: 3000, xp: 80, metric: (r) => Math.round(r.damage) },
  { id: 'ch_heal500', name: 'Mender', desc: 'Heal or shield 500 health.', target: 500, xp: 80, metric: (r) => Math.round(r.healing) },
  { id: 'ch_play3', name: 'Warm Up', desc: 'Play 3 matches.', target: 3, xp: 70, metric: () => 1 },
  { id: 'ch_ult2', name: 'Unleash Power', desc: 'Cast your ultimate 2 times.', target: 2, xp: 60, metric: (r) => r.ultimatesCast },
  { id: 'ch_assist5', name: 'Team Player', desc: 'Earn 5 assists.', target: 5, xp: 70, metric: (r) => r.assists },
  { id: 'ch_realm', name: 'Realm Wanderer', desc: 'Complete a match outside Dawnspire Reach.', target: 1, xp: 80, metric: (r) => (r.realm && r.realm !== 'dawnspire' ? 1 : 0) },
  { id: 'ch_nodeath', name: 'Untouchable', desc: 'Finish a match with no deaths.', target: 1, xp: 100, metric: (r) => (r.deaths === 0 ? 1 : 0) },
];

export const CHALLENGES_PER_DAY = 3;

/* ------------------------------------------------------------------ */
/* Level curves                                                         */
/* ------------------------------------------------------------------ */

/** XP required to go from `level` to `level + 1`. */
export const xpToNextLevel = (level) => 120 + 60 * (level - 1);
export const MAX_PLAYER_LEVEL = 50;
/** Mastery rank n -> n+1 costs this much champion XP. */
export const masteryCost = (rank) => 150 * rank;
export const MAX_MASTERY_RANK = 10;
