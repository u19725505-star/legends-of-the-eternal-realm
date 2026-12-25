/**
 * Local progression: profile, XP / levels, champion mastery, match history,
 * statistics, achievements, daily challenges and the cosmetic inventory.
 * All state lives in a versioned SaveStore (LocalStorage). Nothing here
 * affects combat: cosmetics are purely visual.
 */

import { PLAYABLE_IDS } from '../data/champions.js';
import { REALM_IDS } from '../data/realms.js';
import {
  ACHIEVEMENTS, CHALLENGES_PER_DAY, CHALLENGE_POOL, COSMETICS, DEFAULT_EQUIPPED, DIFFICULTIES,
  MAX_MASTERY_RANK, MAX_PLAYER_LEVEL, masteryCost, xpToNextLevel,
} from '../data/progression-data.js';
import { SaveStore, SAVE_VERSION } from '../core/storage.js';
import { createRng, dateKey, hashString } from '../core/util.js';

const MAX_HISTORY = 25;

export function createDefaultSave() {
  const mastery = {};
  for (const id of PLAYABLE_IDS) mastery[id] = { xp: 0, matches: 0, wins: 0 };
  return {
    version: SAVE_VERSION,
    createdAt: Date.now(),
    profile: { name: 'Awakened One', xp: 0 },
    stats: {
      matches: 0, wins: 0, losses: 0, kills: 0, deaths: 0, assists: 0, damage: 0, healing: 0,
      captureSeconds: 0, playSeconds: 0, streak: 0, bestStreak: 0, ultimates: 0,
    },
    mastery,
    history: [],
    achievements: {},
    realms: Object.fromEntries(REALM_IDS.map((id) => [id, { matches: 0, wins: 0, bestAttunement: 0 }])),
    codex: { realms: {} },
    cosmetics: {
      owned: COSMETICS.filter((c) => c.unlock.kind === 'default').map((c) => c.id),
      equipped: { ...DEFAULT_EQUIPPED },
    },
    challenges: { dateKey: null, items: [] },
    settings: {
      muted: false, volume: 0.7, sfxVolume: 1, ambientVolume: 0.6, quality: 'auto', screenShake: true,
      difficulty: 'warrior', lastChampion: 'auren', lastRealm: 'dawnspire', seenIntro: false, tutorialDone: false,
    },
  };
}

/** Converts total XP into level information. */
export function levelFromXp(totalXp) {
  let level = 1;
  let rest = totalXp;
  while (level < MAX_PLAYER_LEVEL && rest >= xpToNextLevel(level)) {
    rest -= xpToNextLevel(level);
    level += 1;
  }
  const needed = level >= MAX_PLAYER_LEVEL ? 0 : xpToNextLevel(level);
  return { level, into: rest, needed, ratio: needed ? rest / needed : 1 };
}

export function masteryFromXp(xp) {
  let rank = 1;
  let rest = xp;
  while (rank < MAX_MASTERY_RANK && rest >= masteryCost(rank)) {
    rest -= masteryCost(rank);
    rank += 1;
  }
  const needed = rank >= MAX_MASTERY_RANK ? 0 : masteryCost(rank);
  return { rank, into: rest, needed, ratio: needed ? rest / needed : 1 };
}

/** XP awarded for a result, with a readable breakdown. */
export function calculateMatchXp(result) {
  if (result.reason === 'forfeit') return { total: 10, parts: [{ label: 'Participation', xp: 10 }] };
  const mult = (DIFFICULTIES[result.difficulty] || DIFFICULTIES.warrior).xp;
  const parts = [
    { label: 'Participation', xp: 30 + Math.min(60, Math.round(result.duration / 60) * 8) },
    { label: result.won ? 'Victory' : 'Valiant effort', xp: result.won ? 70 : 15 },
    { label: `Champions defeated (${result.kills})`, xp: result.kills * 8 },
    { label: `Assists (${result.assists})`, xp: result.assists * 4 },
    { label: 'Relic attunement', xp: Math.round(result.captureSeconds * 0.8) },
    { label: 'Damage & support', xp: Math.round(result.damage / 150 + result.healing / 150) },
  ].filter((p) => p.xp > 0);
  let total = parts.reduce((s, p) => s + p.xp, 0);
  if (mult !== 1) {
    const bonus = Math.round(total * (mult - 1));
    parts.push({ label: `${DIFFICULTIES[result.difficulty].name} difficulty`, xp: bonus });
    total += bonus;
  }
  return { total, parts };
}

/** Picks CHALLENGES_PER_DAY challenges deterministically for a date key. */
export function pickDailyChallenges(key) {
  const rng = createRng(hashString(key));
  return rng.shuffle(CHALLENGE_POOL).slice(0, CHALLENGES_PER_DAY);
}

export class Progression {
  constructor(store = new SaveStore(createDefaultSave)) {
    this.store = store;
    this.ensureChallenges();
  }

  get data() { return this.store.data; }
  get profile() { return this.data.profile; }
  get settings() { return this.data.settings; }
  get levelInfo() { return levelFromXp(this.data.profile.xp); }
  masteryInfo(champId) { return masteryFromXp(this.data.mastery[champId]?.xp || 0); }

  save() { return this.store.save(); }

  /** Marks a realm's chronicle as discovered (shown in the Lore Codex). */
  discoverRealm(realmId) {
    if (!REALM_IDS.includes(realmId) || this.data.codex.realms[realmId]) return false;
    this.data.codex.realms[realmId] = Date.now();
    this.save();
    return true;
  }

  isRealmDiscovered(realmId) { return !!this.data.codex.realms[realmId]; }

  realmRecord(realmId) {
    return this.data.realms[realmId] || { matches: 0, wins: 0, bestAttunement: 0 };
  }

  setName(name) {
    const clean = String(name).replace(/[<>]/g, '').trim().slice(0, 18);
    if (clean) this.profile.name = clean;
    this.save();
  }

  updateSettings(patch) {
    Object.assign(this.data.settings, patch);
    this.save();
  }

  /* ---------------- challenges ---------------- */

  ensureChallenges(now = new Date()) {
    const key = dateKey(now);
    if (this.data.challenges.dateKey === key && this.data.challenges.items.length) return;
    this.data.challenges = {
      dateKey: key,
      items: pickDailyChallenges(key).map((c) => ({ id: c.id, progress: 0, done: false })),
    };
    this.save();
  }

  challengeView() {
    return this.data.challenges.items.map((it) => {
      const def = CHALLENGE_POOL.find((c) => c.id === it.id);
      return { ...def, progress: Math.min(it.progress, def.target), done: it.done };
    });
  }

  /* ---------------- cosmetics ---------------- */

  isUnlocked(cosmetic) {
    return this.data.cosmetics.owned.includes(cosmetic.id);
  }

  equip(id) {
    const c = COSMETICS.find((x) => x.id === id);
    if (!c || !this.isUnlocked(c)) return false;
    this.data.cosmetics.equipped[c.type] = id;
    this.save();
    return true;
  }

  equippedCosmetic(type) {
    return COSMETICS.find((c) => c.id === this.data.cosmetics.equipped[type]) || COSMETICS.find((c) => c.id === DEFAULT_EQUIPPED[type]);
  }

  /** Visual cosmetics passed to a match for the player's champion. */
  matchCosmetics() {
    return { skinColor: this.equippedCosmetic('skin').color, trailColor: this.equippedCosmetic('trail').color };
  }

  /** Grants every cosmetic whose unlock condition is now satisfied. Returns the new ones. */
  evaluateCosmeticUnlocks() {
    const d = this.data;
    const level = this.levelInfo.level;
    const topMastery = Math.max(...Object.values(d.mastery).map((m) => masteryFromXp(m.xp).rank));
    const unlocked = [];
    for (const c of COSMETICS) {
      if (d.cosmetics.owned.includes(c.id)) continue;
      const u = c.unlock;
      const ok =
        (u.kind === 'level' && level >= u.value) ||
        (u.kind === 'mastery' && topMastery >= u.value) ||
        (u.kind === 'achievement' && !!d.achievements[u.value]);
      if (ok) {
        d.cosmetics.owned.push(c.id);
        unlocked.push(c);
      }
    }
    return unlocked;
  }

  /* ---------------- recording matches ---------------- */

  /**
   * Applies a finished match to the profile.
   * @returns a summary used by the results screen.
   */
  recordMatch(result, now = new Date()) {
    this.ensureChallenges(now);
    const d = this.data;
    const levelBefore = this.levelInfo.level;
    const masteryBefore = this.masteryInfo(result.champion).rank;
    const xp = calculateMatchXp(result);

    // statistics
    const s = d.stats;
    s.matches += 1;
    if (result.won) { s.wins += 1; s.streak += 1; s.bestStreak = Math.max(s.bestStreak, s.streak); } else { s.losses += 1; s.streak = 0; }
    s.kills += result.kills;
    s.deaths += result.deaths;
    s.assists += result.assists;
    s.damage += result.damage;
    s.healing += result.healing;
    s.captureSeconds += result.captureSeconds;
    s.playSeconds += result.duration;
    s.ultimates += result.ultimatesCast;

    // realm record
    if (result.realm) {
      const rr = d.realms[result.realm] || (d.realms[result.realm] = { matches: 0, wins: 0, bestAttunement: 0 });
      rr.matches += 1;
      if (result.won) rr.wins += 1;
      rr.bestAttunement = Math.max(rr.bestAttunement || 0, result.attunement ? result.attunement[0] : 0);
      if (!d.codex.realms[result.realm]) d.codex.realms[result.realm] = Date.now();
    }

    // mastery
    const m = d.mastery[result.champion] || (d.mastery[result.champion] = { xp: 0, matches: 0, wins: 0 });
    m.matches += 1;
    if (result.won) m.wins += 1;
    m.xp += Math.round(xp.total * 0.8);

    // challenges (forfeits do not count)
    const completedChallenges = [];
    let challengeXp = 0;
    if (result.reason !== 'forfeit') {
      for (const it of d.challenges.items) {
        if (it.done) continue;
        const def = CHALLENGE_POOL.find((c) => c.id === it.id);
        it.progress += def.metric(result);
        if (it.progress >= def.target) {
          it.done = true;
          challengeXp += def.xp;
          completedChallenges.push(def);
        }
      }
    }
    d.profile.xp += xp.total + challengeXp;

    // achievements
    const newAchievements = [];
    if (result.reason !== 'forfeit') {
      for (const a of ACHIEVEMENTS) {
        if (d.achievements[a.id]) continue;
        let ok = false;
        try { ok = !!a.check(d, result); } catch { ok = false; }
        if (ok) {
          d.achievements[a.id] = Date.now();
          newAchievements.push(a);
        }
      }
    }
    const newCosmetics = this.evaluateCosmeticUnlocks();

    // history
    d.history.unshift({
      at: now.getTime(), champion: result.champion, realm: result.realm || 'dawnspire', won: result.won, reason: result.reason,
      difficulty: result.difficulty, kills: result.kills, deaths: result.deaths, assists: result.assists,
      duration: Math.round(result.duration), xp: xp.total + challengeXp, attunement: result.attunement,
    });
    d.history.length = Math.min(d.history.length, MAX_HISTORY);

    this.save();
    return {
      xp, challengeXp, completedChallenges, newAchievements, newCosmetics,
      levelBefore, levelAfter: this.levelInfo.level,
      masteryBefore, masteryAfter: this.masteryInfo(result.champion).rank,
      persisted: this.store.persistent && !this.store.lastError,
    };
  }

  resetAll() {
    this.store.reset();
    this.ensureChallenges();
  }
}
