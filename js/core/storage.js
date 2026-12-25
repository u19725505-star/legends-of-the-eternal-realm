/**
 * Versioned LocalStorage wrapper.
 *
 * - Falls back to an in-memory store if LocalStorage is unavailable
 *   (private mode, blocked cookies, Node tests).
 * - Corrupt data is moved to a backup key rather than silently lost.
 * - `migrations[n]` upgrades save data from version n to n + 1.
 */

export const SAVE_KEY = 'eternalrealm.save';
export const SAVE_VERSION = 1;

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

/** Migration table. Add `1: (data) => {...}` when bumping SAVE_VERSION to 2. */
export const migrations = {};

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

  /** Fills in keys added after the save was written, without touching existing values. */
  mergeDefaults(data) {
    const base = this.createDefault();
    const fill = (target, defaults) => {
      for (const k of Object.keys(defaults)) {
        if (target[k] === undefined) target[k] = defaults[k];
        else if (defaults[k] && typeof defaults[k] === 'object' && !Array.isArray(defaults[k]) && typeof target[k] === 'object' && target[k] !== null) {
          fill(target[k], defaults[k]);
        }
      }
      return target;
    };
    return fill(data, base);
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

  reset() {
    this.data = this.createDefault();
    this.save();
    return this.data;
  }
}
