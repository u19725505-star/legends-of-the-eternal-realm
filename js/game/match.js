/**
 * Match state machine for ASTRAL RELIC — CAPTURE AND DEFEND.
 *
 * Rules
 *  - 3v3. The Relic circle sits in the arena centre.
 *  - A team with living champions in the circle and NO enemy inside attunes
 *    the Relic (faster with more champions) while the other team's
 *    attunement drains. Both teams inside = contested, nothing changes.
 *  - 100% attunement wins immediately. Kills never end the match.
 *  - At time-out the higher attunement wins; ties fall back to kills, then damage.
 *  - Dead champions cannot hold the circle and respawn at their ward.
 */

import { ARENA, TEAM_PLAYER, TEAM_ENEMY, getArena } from './arena.js';
import { initRealm, updateRealm } from './realm-mechanics.js';
import { CHAMPIONS, PLAYABLE_IDS } from '../data/champions.js';
import { DIFFICULTIES } from '../data/progression-data.js';
import {
  canAct, canMove, createUnit, moveSpeed, resolveUnitCollisions, respawnUnit, spawnZone,
  updateChannel, updateMotion, updateProjectiles, updateUnitTimers, updateZones,
} from './combat.js';
import { basicAttack, castAbility } from './abilities.js';
import { createAI, updateAI } from './ai.js';
import { createRng, distSq, lerpAngle } from '../core/util.js';
import { resolveWorld } from './arena.js';

export const MATCH_CONFIG = {
  timeLimit: 360,
  countdown: 3.5,
  baseCaptureRate: 3.4, // % per second for a single champion (was 2.2; raised so most matches end by capture, see docs/reports/step2-relic-pacing.md)
  stackBonus: 0.45, // extra rate per additional champion
  drainFactor: 1.2, // how fast an uncontested capture erodes the opposing meter
  idleDecay: 0.6, // % per second when the circle is empty
};

// A booth-friendly variant: the same 3-v-3 objective with a strict two-minute clock.
export const QUICK_MATCH_CONFIG = Object.freeze({ timeLimit: 120, baseCaptureRate: 8.5 });

export class Match {
  /**
   * @param {object} opts
   * @param {string} opts.playerChampId
   * @param {string} [opts.difficulty]
   * @param {number} [opts.seed]
   * @param {{skinColor?:string, trailColor?:string}} [opts.cosmetics]
   * @param {boolean} [opts.autopilot] let the AI also drive the player (tests / demos)
   */
  constructor(opts) {
    this.arena = opts.arena || (opts.realmId ? getArena(opts.realmId) : ARENA);
    this.realmId = opts.realmId || (this.arena === ARENA ? 'dawnspire' : this.arena.id);
    this.modeId = opts.modeId === 'quick' ? 'quick' : 'standard';
    this.config = { ...MATCH_CONFIG, ...(this.modeId === 'quick' ? QUICK_MATCH_CONFIG : {}), ...(opts.config || {}) };
    this.difficultyId = DIFFICULTIES[opts.difficulty] ? opts.difficulty : 'warrior';
    this.difficulty = DIFFICULTIES[this.difficultyId];
    this.rng = createRng(opts.seed ?? (Date.now() >>> 0));
    this.idCounter = 1;
    this.time = 0;
    this.countdown = this.config.countdown;
    this.state = 'countdown'; // countdown -> running -> ended
    this.units = [];
    this.projectiles = [];
    this.zones = [];
    this.events = [];
    this.score = [0, 0];
    this.result = null;
    this.relic = {
      x: this.arena.relic.x, y: this.arena.relic.y, radius: this.arena.relic.zoneRadius,
      progress: [0, 0], inside: [0, 0], status: 'idle', pulse: 0, lastAnnounce: -99, milestones: [{}, {}],
    };
    this.playerChampId = opts.playerChampId;
    this.autopilot = !!opts.autopilot;
    this.setupTeams(opts);
    this.setupWards();
    initRealm(this);
  }

  nextId() { return this.idCounter++; }

  emit(type, data) {
    this.events.push({ type, ...data });
    if (this.events.length > 800) this.events.splice(0, 300);
  }

  respawnDelay() {
    return 5 + Math.min(5, (this.time / 60) * 1.2);
  }

  /* ---------------- setup ---------------- */

  setupTeams(opts) {
    const diff = this.difficulty;
    const rng = this.rng;
    const player = createUnit(this, {
      team: TEAM_PLAYER, champId: opts.playerChampId, isPlayer: true, spawnIndex: 0,
      x: this.arena.spawns[0][0].x, y: this.arena.spawns[0][0].y,
      name: 'You', cosmetics: opts.cosmetics || null,
    });
    this.player = player;
    this.units.push(player);

    const allyChamps = opts.allyChamps || rng.shuffle(PLAYABLE_IDS.filter((id) => id !== opts.playerChampId)).slice(0, 2);
    const allyRoles = ['objective', 'defensive'];
    allyChamps.slice(0, 2).forEach((champId, i) => {
      const s = this.arena.spawns[0][i + 1];
      const u = createUnit(this, { team: TEAM_PLAYER, champId, spawnIndex: i + 1, x: s.x, y: s.y });
      u.ai = createAI(allyRoles[i], this.difficulties.ally, rng);
      this.units.push(u);
    });

    const enemyChamps = (opts.enemyChamps || rng.shuffle(PLAYABLE_IDS)).slice(0, 3);
    const enemyRoles = rng.shuffle(['objective', 'aggressive', 'defensive']);
    enemyChamps.forEach((champId, i) => {
      const s = this.arena.spawns[1][i];
      const u = createUnit(this, {
        team: TEAM_ENEMY, champId, spawnIndex: i, x: s.x, y: s.y,
        name: CHAMPIONS[champId].enemyAlias, hpMult: diff.health, dmgMult: diff.damage,
      });
      u.ai = createAI(enemyRoles[i], diff, rng);
      this.units.push(u);
    });
    if (this.autopilot) player.ai = createAI('objective', this.difficulties.ally, rng);
  }

  get difficulties() {
    return { ally: DIFFICULTIES.warrior, enemy: this.difficulty };
  }

  setupWards() {
    for (const w of this.arena.wards) {
      spawnZone(this, {
        team: w.team, src: null, x: w.x, y: w.y, r: w.radius, duration: Infinity, tick: 0.25,
        enemy: { dps: 160 }, ally: { hpPct: 0.15 }, color: w.team === TEAM_PLAYER ? '#7fe7ff' : '#ff6a86', style: 'ward',
      });
    }
  }

  /* ---------------- main update ---------------- */

  /**
   * @param {number} dt seconds
   * @param {object|null} playerIntent intent for the player's champion
   */
  update(dt, playerIntent) {
    if (this.state === 'ended') return;
    this.relic.pulse += dt;

    if (this.state === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.state = 'running';
        this.emit('announce', { text: 'Seize the Relic!', tone: 'good' });
      }
      return;
    }

    this.time += dt;

    for (const u of this.units) {
      if (!u.alive) {
        u.respawnTimer -= dt;
        if (u.respawnTimer <= 0) respawnUnit(this, u);
        continue;
      }
      let intent = null;
      if (u.isPlayer && !this.autopilot) intent = playerIntent;
      else if (u.ai) intent = updateAI(this, u, dt);
      updateUnitTimers(this, u, dt);
      this.applyIntent(u, intent, dt);
      updateMotion(this, u, dt);
      updateChannel(this, u, dt);
    }

    resolveUnitCollisions(this);
    updateProjectiles(this, dt);
    updateZones(this, dt);
    updateRealm(this, dt);
    this.updateRelic(dt);
    this.checkEnd();
  }

  applyIntent(u, intent, dt) {
    u.moving = false;
    if (!intent || !canAct(u) && !canMove(u)) return;

    if (canMove(u) && (intent.mx || intent.my)) {
      const l = Math.hypot(intent.mx, intent.my);
      if (l > 0.05) {
        const sp = moveSpeed(u) * Math.min(1, l);
        u.x += (intent.mx / l) * sp * dt;
        u.y += (intent.my / l) * sp * dt;
        u.moving = true;
        u.anim += sp * dt * 0.05;
        if (!intent.face) u.facing = lerpAngle(u.facing, Math.atan2(intent.my, intent.mx), Math.min(1, dt * 14));
      }
    }
    if (intent.face && canAct(u)) {
      u.facing = lerpAngle(u.facing, Math.atan2(intent.face.y, intent.face.x), Math.min(1, dt * 18));
    }
    resolveWorld(this.arena, u, u.radius);

    if (!canAct(u)) return;
    if (intent.casts) {
      for (const c of intent.casts) castAbility(this, u, c.slot, c.aim || intent.aim);
    }
    if (intent.basic && intent.aim) basicAttack(this, u, intent.aim);
  }

  /* ---------------- Astral Relic ---------------- */

  updateRelic(dt) {
    const r = this.relic;
    const cfg = this.config;
    const inside = [[], []];
    for (const u of this.units) {
      if (!u.alive) continue;
      if (distSq(u.x, u.y, r.x, r.y) <= (r.radius + u.radius * 0.3) ** 2) inside[u.team].push(u);
    }
    r.inside = [inside[0].length, inside[1].length];
    const prev = r.status;

    if (inside[0].length && inside[1].length) {
      r.status = 'contested';
      for (const u of [...inside[0], ...inside[1]]) u.stats.contestSeconds += dt;
    } else if (inside[0].length || inside[1].length) {
      const t = inside[0].length ? TEAM_PLAYER : TEAM_ENEMY;
      const o = 1 - t;
      const n = inside[t].length;
      const rate = cfg.baseCaptureRate * (1 + cfg.stackBonus * (n - 1));
      r.progress[t] = Math.min(100, r.progress[t] + rate * dt);
      r.progress[o] = Math.max(0, r.progress[o] - rate * cfg.drainFactor * dt);
      r.status = t === TEAM_PLAYER ? 'attuning-player' : 'attuning-enemy';
      for (const u of inside[t]) u.stats.captureSeconds += dt;
    } else {
      r.status = 'idle';
      for (let t = 0; t < 2; t++) r.progress[t] = Math.max(0, r.progress[t] - cfg.idleDecay * dt);
    }

    if (r.status !== prev) this.announceRelic(r.status);
    for (let t = 0; t < 2; t++) {
      for (const m of [50, 75, 90]) {
        if (r.progress[t] >= m && !r.milestones[t][m]) {
          r.milestones[t][m] = true;
          this.emit('announce', {
            text: t === TEAM_PLAYER ? `Relic ${m}% attuned to you!` : `The Hollow Court has drained ${m}% of the Relic!`,
            tone: t === TEAM_PLAYER ? 'good' : 'bad',
          });
        }
        if (r.progress[t] < m - 10) r.milestones[t][m] = false;
      }
    }
  }

  announceRelic(status) {
    const r = this.relic;
    if (this.time - r.lastAnnounce < 3) return;
    const text = {
      contested: 'The Relic is contested!',
      'attuning-player': 'Your team is attuning the Relic',
      'attuning-enemy': 'The Hollow Court is draining the Relic!',
    }[status];
    if (!text) return;
    r.lastAnnounce = this.time;
    this.emit('announce', { text, tone: status === 'attuning-enemy' ? 'bad' : status === 'contested' ? 'warn' : 'good' });
  }

  /* ---------------- end conditions ---------------- */

  checkEnd() {
    const p = this.relic.progress;
    if (p[0] >= 100) return this.end(TEAM_PLAYER, 'relic');
    if (p[1] >= 100) return this.end(TEAM_ENEMY, 'relic');
    if (this.time >= this.config.timeLimit) {
      const diff = p[0] - p[1];
      if (Math.abs(diff) > 1) return this.end(diff > 0 ? TEAM_PLAYER : TEAM_ENEMY, 'time');
      const k = this.teamStat(0, 'kills') - this.teamStat(1, 'kills');
      if (k !== 0) return this.end(k > 0 ? TEAM_PLAYER : TEAM_ENEMY, 'time-kills');
      const d = this.teamStat(0, 'damage') - this.teamStat(1, 'damage');
      return this.end(d >= 0 ? TEAM_PLAYER : TEAM_ENEMY, 'time-damage');
    }
    return undefined;
  }

  teamStat(team, key) {
    return this.units.filter((u) => u.team === team).reduce((s, u) => s + u.stats[key], 0);
  }

  /** Ends the match. `winner` is a team index. */
  end(winner, reason) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this.result = this.buildResult(winner, reason);
    this.emit('end', { winner, reason, result: this.result });
  }

  /** Voluntary forfeit from the pause menu. */
  forfeit() {
    if (this.state === 'ended') return;
    this.end(TEAM_ENEMY, 'forfeit');
  }

  buildResult(winner, reason) {
    const p = this.player;
    const roster = this.units.map((u) => ({
      name: u.isPlayer ? 'You' : u.name, champId: u.champId, team: u.team, isPlayer: u.isPlayer,
      kills: u.stats.kills, deaths: u.stats.deaths, assists: u.stats.assists,
      damage: Math.round(u.stats.damage), healing: Math.round(u.stats.healing),
    }));
    return {
      won: winner === TEAM_PLAYER,
      winner,
      reason,
      duration: this.time,
      champion: this.playerChampId,
      realm: this.realmId,
      difficulty: this.difficultyId,
      modeId: this.modeId,
      kills: p.stats.kills,
      deaths: p.stats.deaths,
      assists: p.stats.assists,
      damage: Math.round(p.stats.damage),
      damageTaken: Math.round(p.stats.damageTaken),
      healing: Math.round(p.stats.healing),
      captureSeconds: p.stats.captureSeconds,
      contestSeconds: p.stats.contestSeconds,
      ultimatesCast: p.stats.ultimatesCast,
      revives: p.stats.revives,
      abilitiesCast: p.stats.abilitiesCast,
      teamKills: [this.teamStat(0, 'kills'), this.teamStat(1, 'kills')],
      attunement: [Math.round(this.relic.progress[0]), Math.round(this.relic.progress[1])],
      roster,
    };
  }
}
