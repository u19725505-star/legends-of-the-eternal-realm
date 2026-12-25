/**
 * Versioned LocalStorage wrapper.
 *
 * - Falls back to an in-memory store if LocalStorage is unavailable
 *   (private mode, blocked cookies, Node tests).
 * - Corrupt data is moved to a backup key rather than silently lost.
 * - `migrations[n]` upgrades save data from version n to n + 1.
 */

export const SAVE_KEY = 'eternalrealm.save';
export const SAVE_VERSION = 2;

class MemoryBackend {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

export function detectBackend() {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return new MemoryBackend();
    const probe = '__eternalrealm_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return new MemoryBackend();
  }
}

/**
 * Migration table: `migrations[n]` upgrades save data from version n to n + 1.
 *  v1 -> v2 (First Awakening, complete edition): per-realm records, codex discovery,
 *  separate audio volumes and the tutorial flag. Champion mastery for the four new
 *  champions is filled in by mergeDefaults().
 */
export const migrations = {
  1: (data) => {
    data.realms = data.realms && typeof data.realms === 'object' ? data.realms : {};
    data.codex = data.codex && typeof data.codex === 'object' ? data.codex : { realms: {} };
    data.settings = data.settings && typeof data.settings === 'object' ? data.settings : {};
    if (data.settings.sfxVolume === undefined) data.settings.sfxVolume = 1;
    if (data.settings.ambientVolume === undefined) data.settings.ambientVolume = 0.6;
    data.settings.tutorialDone = !!(data.stats && data.stats.matches > 0);
    for (const h of Array.isArray(data.history) ? data.history : []) if (!h.realm) h.realm = 'dawnspire';
    return data;
  },
};

export function migrate(data) {
  let v = data.version || 0;
  while (v < SAVE_VERSION) {
    const fn = migrations[v];
    if (!fn) throw new Error(`No migration from save version ${v}`);
    data = fn(data) || data;
    v += 1;
    data.version = v;
  }
  return data;
}

export class SaveStore {
  /**
   * @param {() => object} createDefault factory for a fresh save
   * @param {object} [backend] storage backend (defaults to LocalStorage / memory)
   */
  constructor(createDefault, backend = detectBackend(), key = SAVE_KEY) {
    this.createDefault = createDefault;
    this.backend = backend;
    this.key = key;
    this.persistent = !(backend instanceof MemoryBackend);
    this.lastError = null;
    this.data = this.load();
  }

  load() {
    let raw = null;
    try {
      raw = this.backend.getItem(this.key);
    } catch (e) {
      this.lastError = e;
    }
    if (!raw) return this.createDefault();
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') throw new Error('Save is not an object');
      if ((parsed.version || 0) > SAVE_VERSION) throw new Error('Save is from a newer game version');
      return this.mergeDefaults(migrate(parsed));
    } catch (e) {
      this.lastError = e;
      try { this.backend.setItem(`${this.key}.backup`, raw); } catch { /* ignore */ }
      return this.createDefault();
    }
  }

  /**
   * Fills in keys added after the save was written and repairs values of the wrong type
   * (valid JSON with a damaged shape, e.g. `"profile": "x"` or `"history": 5`) with defaults,
   * without touching well-formed existing values.
   */
  mergeDefaults(data) {
    const base = this.createDefault();
    const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    const repair = (value, def) => {
      if (value === undefined || value === null) return def;
      if (def === null) return value; // optional slot (e.g. a date key that is null until first use)
      if (Array.isArray(def)) return Array.isArray(value) ? value : def;
      if (isObj(def)) {
        if (!isObj(value)) return def;
        for (const k of Object.keys(def)) value[k] = repair(value[k], def[k]);
        return value;
      }
      if (typeof def === 'number') return Number.isFinite(value) && value >= 0 ? value : def;
      return typeof value === typeof def ? value : def;
    };
    const merged = repair(isObj(data) ? data : {}, base);
    // Map-like sections hold one object per champion / realm: replace broken entries with defaults.
    for (const section of ['mastery', 'realms']) {
      for (const k of Object.keys(base[section] || {})) merged[section][k] = repair(merged[section][k], base[section][k]);
    }
    if (Array.isArray(merged.history)) merged.history = merged.history.filter(isObj);
    if (merged.cosmetics && Array.isArray(merged.cosmetics.owned)) {
      merged.cosmetics.owned = merged.cosmetics.owned.filter((id) => typeof id === 'string');
    }
    return merged;
  }

  save() {
    try {
      this.data.version = SAVE_VERSION;
      this.data.savedAt = Date.now();
      this.backend.setItem(this.key, JSON.stringify(this.data));
      this.lastError = null;
      return true;
    } catch (e) {
      this.lastError = e;
      return false;
    }
  }

  /** Pretty JSON of the current save, for the manual backup box in Settings. */
  exportText() {
    return JSON.stringify({ ...this.data, savedAt: Date.now() }, null, 1);
  }

  /**
   * Replaces the save with pasted JSON after validating, migrating and merging it.
   * Returns { ok, error }. The previous save is kept as a backup key.
   */
  importText(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not a save object');
      if (!parsed.profile || !parsed.stats || !parsed.mastery) throw new Error('missing profile data');
      if ((parsed.version || 0) > SAVE_VERSION) throw new Error('save is from a newer game version');
      const merged = this.mergeDefaults(migrate(parsed));
      try { this.backend.setItem(`${this.key}.backup`, JSON.stringify(this.data)); } catch { /* ignore */ }
      this.data = merged;
      this.save();
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message || String(e) };
    }
  }

  /** Restores the backup written when a corrupt save was detected or before an import. */
  restoreBackup() {
    try {
      const raw = this.backend.getItem(`${this.key}.backup`);
      if (!raw) return { ok: false, error: 'No backup found.' };
      return this.importText(raw);
    } catch (e) {
      return { ok: false, error: e.message || String(e) };
    }
  }

  hasBackup() {
    try { return !!this.backend.getItem(`${this.key}.backup`); } catch { return false; }
  }

  reset() {
    this.data = this.createDefault();
    this.save();
    return this.data;
  }
}
