/**
 * DOM user interface: screens (title, select, intro, codex, profile, results)
 * and the in-match HUD. Game logic never touches the DOM directly; main.js
 * passes state in and this module renders it.
 */

import { CHAMPIONS, PLAYABLE_IDS, ABILITY_SLOTS } from '../data/champions.js';
import { ANTAGONIST, CHAPTER_TITLE, FACTIONS, LOADING_TIPS, MODE_NAME, STORY_INTRO, arenaIntroFor } from '../data/lore.js';
import { REALMS, getRealm } from '../data/realms.js';
import {
  ACHIEVEMENTS, COSMETICS, COSMETIC_TYPES, DIFFICULTIES, describeUnlock,
} from '../data/progression-data.js';
import { formatDuration, formatTime, escapeHtml } from '../core/util.js';
import { canAct, totalShield } from '../game/combat.js';
import { drawUnit } from '../render/champion-art.js';
import { drawRealmPreview } from '../render/realm-art.js';

/** getElementById that fails loudly if the markup and code drift apart. */
export function el(id) {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Missing element #${id}`);
  return e;
}

const SCREENS = ['title', 'realms', 'select', 'intro', 'codex', 'profile', 'howto', 'settings', 'results'];

const REASON_TEXT = {
  relic: 'The Astral Relic was fully attuned.',
  time: 'Time ran out — the stronger attunement decided the match.',
  'time-kills': 'Time ran out with equal attunement — decided by champions defeated.',
  'time-damage': 'Time ran out in a dead heat — decided by damage dealt.',
  forfeit: 'You left the arena.',
};

/* ------------------------------------------------------------------ */
/* Screen management                                                    */
/* ------------------------------------------------------------------ */

export class ScreenManager {
  constructor() { this.current = 'title'; }

  show(name) {
    for (const s of SCREENS) el(`screen-${s}`).classList.toggle('active', s === name);
    this.current = name;
    const scroller = name ? document.getElementById(`screen-${name}`) : null;
    if (scroller) scroller.scrollTop = 0;
    syncPressed();
    // Keyboard / screen-reader users: move focus into the new screen (its heading), and release focus
    // when the match starts so Space / Enter do not re-press a leftover menu button.
    if (!scroller) {
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    } else if (this.shown) {
      const target = scroller.querySelector('[data-autofocus]') || scroller.querySelector('h1, h2');
      if (target) {
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      }
    }
    this.shown = true;
  }
}

const PRESSED_SELECTOR = '.realm-card, .champ-card, .diff-btn, .tab, .seg .btn';

/** Mirrors the visual "selected / active" state of choice buttons into `aria-pressed` (not colour-only). */
export function syncPressed(root = document) {
  root.querySelectorAll(PRESSED_SELECTOR).forEach((b) => {
    b.setAttribute('aria-pressed', String(b.classList.contains('selected') || b.classList.contains('active')));
  });
}

/* ------------------------------------------------------------------ */
/* Portraits                                                            */
/* ------------------------------------------------------------------ */

/** Plain badge used when the procedural portrait cannot be drawn (keeps the champion cards usable). */
function drawPortraitFallback(canvas, champId) {
  try {
    const champ = CHAMPIONS[champId];
    const size = 152;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = champ.palette.dark || '#241a4a';
    ctx.beginPath(); ctx.arc(size / 2, size / 2, 52, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = champ.palette.primary || '#e8c984'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 56px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(champ.name.charAt(0), size / 2, size / 2 + 3);
  } catch (e) { console.error(e); }
}

/** Draws a champion portrait; never throws (a failed drawing falls back to a simple badge). */
function safePortrait(canvas, champId, team = 0, cosmetics = null) {
  try { drawPortrait(canvas, champId, team, cosmetics); } catch (e) {
    console.error(`Portrait for ${champId} failed`, e);
    drawPortraitFallback(canvas, champId);
  }
}

/** Draws a champion with the in-game procedural art onto a small canvas. */
export function drawPortrait(canvas, champId, team = 0, cosmetics = null) {
  const champ = CHAMPIONS[champId];
  const size = 152;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  const k = 142 / (champ.stats.radius * 6.4);
  ctx.save();
  ctx.translate(size * 0.45, size * 0.52);
  ctx.scale(k, k);
  const fake = {
    id: 1, champ, champId, team, x: 0, y: 0, radius: champ.stats.radius, facing: -0.25, status: [], shields: [], alive: true,
    moving: false, anim: 0, atkAnim: 0, castAnim: 0, hitFlash: 0, isPlayer: false, cosmetics,
  };
  drawUnit(ctx, fake, 1.3, 0);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Title                                                                */
/* ------------------------------------------------------------------ */

export function renderTitle(prog) {
  const lv = prog.levelInfo;
  el('chip-level').textContent = lv.level;
  el('chip-name').textContent = prog.profile.name;
  el('chip-xp').style.width = `${Math.round(lv.ratio * 100)}%`;
  el('chip-title').textContent = prog.equippedCosmetic('title').name;
}

export function renderSoundButtons(muted) {
  const t = muted ? '🔇 Sound: Off' : '🔊 Sound: On';
  el('btn-sound').textContent = t;
  el('btn-sound-pause').textContent = t;
  el('btn-sound-settings').textContent = t;
}

/* ------------------------------------------------------------------ */
/* Champion select                                                      */
/* ------------------------------------------------------------------ */

const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);

export function renderSelect(prog, state) {
  const roster = el('roster');
  roster.innerHTML = '';
  for (const id of PLAYABLE_IDS) {
    const c = CHAMPIONS[id];
    const m = prog.masteryInfo(id);
    const b = document.createElement('button');
    b.className = `champ-card${state.champ === id ? ' selected' : ''}`;
    b.dataset.action = 'select-champ';
    b.dataset.champ = id;
    b.innerHTML = `<span class="mastery-pip">Mastery ${m.rank}</span><canvas></canvas><b>${c.name}</b><small>${c.title}</small><small style="color:${c.palette.primary}">${c.role}</small>`;
    roster.appendChild(b);
  }

  const c = CHAMPIONS[state.champ];
  const rating = (label, n) => `<div class="rating"><small>${label}</small><div class="bar gold"><i style="width:${n * 20}%"></i></div></div>`;
  el('champ-detail').innerHTML = `
    <h3 class="name">${c.name} — ${c.title}</h3>
    <div class="tagline">“${c.tagline}”</div>
    <div><span class="tag" style="color:${c.palette.primary}">${c.role}</span><span class="tag muted">${c.faction}</span><span class="tag muted">Complexity ${stars(c.difficulty + 1).slice(0, 5)}</span></div>
    <p>${c.lore}</p>
    <p><b>Combat identity:</b> ${c.identity}</p>
    <div class="ratings">${rating('Offense', c.ratings.offense)}${rating('Defense', c.ratings.defense)}${rating('Mobility', c.ratings.mobility)}${rating('Control', c.ratings.control)}</div>
    <p class="muted">${c.stats.maxHp} HP · speed ${c.stats.speed} · ${c.basic.type === 'melee' ? 'melee' : 'ranged'} basic attack</p>
    <div class="ab-list">
      ${c.passive ? `<div class="ab-row"><div class="ico">✦</div><div><b>${c.passive.name}</b><span class="cdtag">Passive</span><br>${c.passive.desc}</div></div>` : ''}
      <div class="ab-row"><div class="ico">⚔</div><div><b>${c.basic.name}</b><span class="cdtag">Basic · ${c.basic.damage} dmg</span><br>${c.basic.type === 'melee' ? 'A quick melee strike in a cone.' : c.basic.healAlly ? `Fires a tide-bolt: wounds enemies, or mends an injured ally it strikes (+${c.basic.healAlly}).` : c.basic.effects && c.basic.effects.burn ? 'Fires a bolt that sets the target alight.' : 'Fires a bolt that travels in a line.'}</div></div>
      ${ABILITY_SLOTS.map((s) => {
        const a = c.abilities[s];
        return `<div class="ab-row"><div class="ico">${a.icon}</div><div><b>${a.name}</b><span class="cdtag">${s === 'ult' ? 'Ultimate' : 'Ability'} · ${a.cooldown}s cooldown</span><br>${a.desc}</div></div>`;
      }).join('')}
    </div>`;

  el('difficulty-picker').innerHTML = Object.values(DIFFICULTIES).map((d) =>
    `<button class="diff-btn${state.difficulty === d.id ? ' selected' : ''}" data-action="set-diff" data-diff="${d.id}">${d.name}<small>${d.desc}</small></button>`).join('');

  // Portraits last: the cards, details and difficulty buttons must exist even if a drawing fails.
  roster.querySelectorAll('.champ-card').forEach((b) => safePortrait(b.querySelector('canvas'), b.dataset.champ, 0, null));
}

/* ------------------------------------------------------------------ */
/* Realm select                                                         */
/* ------------------------------------------------------------------ */

export function renderRealms(prog, state) {
  const grid = el('realm-grid');
  grid.innerHTML = '';
  for (const r of REALMS) {
    const rec = prog.realmRecord(r.id);
    const card = document.createElement('button');
    card.className = `realm-card${state.realm === r.id ? ' selected' : ''}`;
    card.dataset.action = 'select-realm';
    card.dataset.realm = r.id;
    card.style.setProperty('--accent', r.theme.accent);
    const home = CHAMPIONS[r.homeChampion];
    card.innerHTML = `<canvas width="320" height="200" aria-hidden="true"></canvas>
      <div class="realm-info"><b>${r.name}</b><small>${r.arenaName}</small>
      <span class="mech"><i>${r.mechanicName}</i> — ${r.mechanicSummary}</span>
      <small class="muted">Home of ${home.name} · ${rec.matches ? `${rec.wins}/${rec.matches} won` : 'not yet played'}</small></div>`;
    grid.appendChild(card);
    try { drawRealmPreview(card.querySelector('canvas'), r); } catch (e) { console.error(e); }
  }
  const r = getRealm(state.realm);
  el('realm-detail').innerHTML = `<h3>${r.name} — ${r.arenaName}</h3><p>${r.blurb}</p><p class="mech"><b>${r.mechanicName}.</b> ${r.mechanicSummary}</p>`;
}

/* ------------------------------------------------------------------ */
/* Arena intro                                                          */
/* ------------------------------------------------------------------ */

export function renderIntro(realmId, champId, difficultyId, tutorial = false) {
  const c = CHAMPIONS[champId];
  const d = DIFFICULTIES[difficultyId];
  const realm = getRealm(realmId);
  const info = arenaIntroFor(realm);
  el('intro-chapter').textContent = `${realm.name} · ${CHAPTER_TITLE}`;
  el('intro-arena').textContent = info.name;
  el('intro-mode').textContent = tutorial ? 'Training — learn the Astral Relic' : MODE_NAME;
  el('intro-story').textContent = info.story;
  el('intro-objectives').innerHTML = info.objectives.map((o) => `<li>${o}</li>`).join('');
  el('intro-versus').innerHTML =
    `<div class="side" style="color:var(--teal)"><b>Dawnbound</b><br>You (${c.name}) + two allied champions</div>` +
    '<div>VS</div>' +
    `<div class="side" style="color:#ff8aa0"><b>${ANTAGONIST.name}</b><br>Three hollowed champions · ${d.name}</div>`;
  el('intro-tip').textContent = `Tip: ${LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)]}`;
  el('screen-intro').style.setProperty('--accent', realm.theme.accent);
}

/* ------------------------------------------------------------------ */
/* Codex                                                                */
/* ------------------------------------------------------------------ */

export const CODEX_TABS = [['story', 'Story'], ['realms', 'Realms'], ['champions', 'Champions'], ['factions', 'Factions']];

export function renderCodex(prog, tab = 'story') {
  const nav = CODEX_TABS.map(([id, label]) => `<button class="tab${tab === id ? ' active' : ''}" data-action="codex-tab" data-tab="${id}">${label}</button>`).join('');
  let body = '';
  if (tab === 'story') {
    body = `
      <div class="card"><h3>${CHAPTER_TITLE}</h3><p>${STORY_INTRO}</p>
        <p>You awaken as a new champion in the ruins of Dawnspire Reach, where a shard of the Core — the <b>Astral Relic</b> — still hovers above the shattered orrery of the Observatory of First Light. Six more realms hold their own shards, and every faction wants theirs.</p></div>
      <div class="card"><h3 style="color:${ANTAGONIST.color}">${ANTAGONIST.name}</h3><p>${ANTAGONIST.blurb}</p></div>
      <div class="card"><h3>Seven Realms, Seven Champions</h3><p>Each realm is the home of a champion and a faction. Fight through all seven realms to learn their ways and earn the title of Master of the Seven.</p></div>`;
  } else if (tab === 'realms') {
    body = REALMS.map((r) => {
      const seen = prog.isRealmDiscovered(r.id);
      const rec = prog.realmRecord(r.id);
      return `<div class="card realm-lore" style="border-color:${r.theme.accent}55"><h3 style="color:${r.theme.accent}">${r.name} <span class="tag muted">${r.arenaName}</span></h3>
        <p>${r.blurb}</p><p><b>${r.mechanicName}.</b> ${r.mechanicSummary}</p>
        ${seen ? `<p>${r.lore}</p><ul class="plain">${r.environment.map((e) => `<li>${e}</li>`).join('')}</ul>`
    : '<p class="muted">🔒 Chronicle sealed. Enter this realm in a match to uncover its full history and environmental secrets.</p>'}
        <small class="muted">${rec.matches ? `Record: ${rec.wins} wins in ${rec.matches} matches · best attunement ${rec.bestAttunement}%` : 'Not yet visited'}</small></div>`;
    }).join('');
  } else if (tab === 'champions') {
    body = PLAYABLE_IDS.map((id) => {
      const c = CHAMPIONS[id];
      return `<div class="card"><h3>${c.name} — ${c.title}</h3><span class="tag" style="color:${c.palette.primary}">${c.role}</span><span class="tag muted">${c.faction}</span><p>${c.lore}</p><p class="muted">${c.identity}</p></div>`;
    }).join('');
  } else {
    body = `<div class="grid two">${FACTIONS.map((f) => `<div class="faction" style="color:${f.color}"><b>${f.name}</b> — ${f.realm}<br><span style="color:#e6ddff">${f.creed}</span></div>`).join('')}</div>`;
  }
  el('codex-body').innerHTML = `<div class="tabs">${nav}</div>${body}`;
}

/* ------------------------------------------------------------------ */
/* Settings                                                             */
/* ------------------------------------------------------------------ */

export function renderSettings(prog, message = '') {
  const s = prog.settings;
  el('set-volume').value = Math.round((s.volume ?? 0.7) * 100);
  el('set-sfx').value = Math.round((s.sfxVolume ?? 1) * 100);
  el('set-ambient').value = Math.round((s.ambientVolume ?? 0.6) * 100);
  document.querySelectorAll('[data-action="set-quality"]').forEach((b) => b.classList.toggle('selected', b.dataset.quality === (s.quality || 'auto')));
  document.querySelectorAll('[data-action="set-shake"]').forEach((b) => b.classList.toggle('selected', (b.dataset.shake === 'on') === (s.screenShake !== false)));
  document.querySelectorAll('[data-action="set-default-diff"]').forEach((b) => b.classList.toggle('selected', b.dataset.diff === s.difficulty));
  el('btn-restore-backup').disabled = !prog.store.hasBackup();
  el('save-msg').textContent = message || (prog.store.persistent ? 'Progress is saved in this browser (LocalStorage).' : 'LocalStorage is unavailable: progress lasts only for this session.');
}

/* ------------------------------------------------------------------ */
/* Profile                                                              */
/* ------------------------------------------------------------------ */

export function renderProfile(prog) {
  const d = prog.data;
  const lv = prog.levelInfo;
  const s = d.stats;
  const wr = s.matches ? Math.round((s.wins / s.matches) * 100) : 0;
  const stat = (label, v) => `<div class="stat"><b>${v}</b><small>${label}</small></div>`;

  const mastery = PLAYABLE_IDS.map((id) => {
    const c = CHAMPIONS[id];
    const m = prog.masteryInfo(id);
    const raw = d.mastery[id];
    return `<div class="stat"><b style="color:${c.palette.primary}">${c.name} · Rank ${m.rank}</b><div class="bar gold"><i style="width:${Math.round(m.ratio * 100)}%"></i></div><small>${raw.matches} matches · ${raw.wins} wins${m.needed ? ` · ${m.into}/${m.needed} XP` : ' · max rank'}</small></div>`;
  }).join('');

  const achievements = ACHIEVEMENTS.map((a) => {
    const got = !!d.achievements[a.id];
    return `<div class="achv${got ? ' unlocked' : ''}"><b>${got ? '★' : '☆'} ${a.name}</b>${a.desc}</div>`;
  }).join('');

  const challenges = prog.challengeView().map((c) =>
    `<div class="chal${c.done ? ' done' : ''}"><b>${c.done ? '✔ ' : ''}${c.name} <span class="muted">(+${c.xp} XP)</span></b>${c.desc}<div class="bar gold" style="margin-top:6px"><i style="width:${Math.round((c.progress / c.target) * 100)}%"></i></div><small class="muted">${c.progress}/${c.target}</small></div>`).join('');

  const cosmetics = Object.keys(COSMETIC_TYPES).map((type) => {
    const items = COSMETICS.filter((c) => c.type === type).map((c) => {
      const owned = prog.isUnlocked(c);
      const equipped = d.cosmetics.equipped[type] === c.id;
      const sw = c.color ? `<span class="swatch" style="background:${c.color}"></span>` : '<span class="swatch none"></span>';
      return `<div class="cosm${owned ? '' : ' locked'}${equipped ? ' equipped' : ''}">${type === 'title' ? '' : sw}<div class="txt"><b>${c.name}</b><small>${owned ? c.desc : describeUnlock(c.unlock)}</small></div>${owned ? `<button class="btn small" data-action="equip" data-cosmetic="${c.id}" ${equipped ? 'disabled' : ''}>${equipped ? 'Equipped' : 'Equip'}</button>` : '<span class="muted">🔒</span>'}</div>`;
    }).join('');
    return `<h3 style="margin-top:10px">${COSMETIC_TYPES[type]}</h3><div class="grid two">${items}</div>`;
  }).join('');

  const history = d.history.length
    ? d.history.slice(0, 10).map((h) =>
      `<div class="hist-row"><span class="${h.won ? 'win' : 'loss'}">${h.won ? 'Victory' : (h.reason === 'forfeit' ? 'Forfeit' : 'Defeat')}</span><span>${CHAMPIONS[h.champion] ? CHAMPIONS[h.champion].name : h.champion} · ${getRealm(h.realm).name} · ${DIFFICULTIES[h.difficulty] ? DIFFICULTIES[h.difficulty].name : ''} · ${h.kills}/${h.deaths}/${h.assists} · ${formatDuration(h.duration)}</span><span class="muted">${new Date(h.at).toLocaleDateString()}</span></div>`).join('')
    : '<p class="muted">No matches yet. Your first battle awaits.</p>';

  el('profile-body').innerHTML = `
    <div class="card">
      <div class="big-level"><div class="chip-level">${lv.level}</div>
        <div style="flex:1"><b style="font:700 1.3rem var(--serif)">${escapeHtml(d.profile.name)}</b> <span class="muted">· ${prog.equippedCosmetic('title').name}</span>
          <div class="xpbar" style="margin:6px 0"><div class="xpfill" style="width:${Math.round(lv.ratio * 100)}%"></div></div>
          <small class="muted">${lv.needed ? `${lv.into} / ${lv.needed} XP to level ${lv.level + 1}` : 'Max level'} · ${d.profile.xp} XP total</small></div></div>
      <div class="name-edit" style="margin-top:10px"><input id="name-input" maxlength="18" value="${escapeHtml(d.profile.name)}" aria-label="Profile name"><button class="btn small" data-action="save-name">Save name</button></div>
    </div>
    <div class="card"><h3>Statistics</h3><div class="grid four">
      ${stat('Matches', s.matches)}${stat('Win rate', `${wr}%`)}${stat('Victories', s.wins)}${stat('Best streak', s.bestStreak)}
      ${stat('Champions defeated', s.kills)}${stat('Deaths', s.deaths)}${stat('Assists', s.assists)}${stat('Damage dealt', Math.round(s.damage).toLocaleString())}
      ${stat('Healed / shielded', Math.round(s.healing).toLocaleString())}${stat('Relic attuned (s)', Math.round(s.captureSeconds))}${stat('Ultimates cast', s.ultimates)}${stat('Time played', formatDuration(s.playSeconds))}
    </div></div>
    <div class="card"><h3>Realm Records</h3><div class="grid three">${REALMS.map((r) => {
    const rec = prog.realmRecord(r.id);
    return `<div class="stat"><b style="color:${r.theme.accent}">${r.name}</b><small>${rec.matches ? `${rec.wins} wins · ${rec.matches} matches · best attunement ${rec.bestAttunement}%` : 'Not yet played'}</small></div>`;
  }).join('')}</div></div>
    <div class="card"><h3>Champion Mastery</h3><div class="grid three">${mastery}</div></div>
    <div class="card"><h3>Daily Challenges</h3><div class="grid three">${challenges}</div><small class="muted">Challenges refresh each local day.</small></div>
    <div class="card"><h3>Achievements (${Object.keys(d.achievements).length}/${ACHIEVEMENTS.length})</h3><div class="grid three">${achievements}</div></div>
    <div class="card"><h3>Cosmetic Inventory</h3><p class="muted">Cosmetics are visual only and never affect combat.</p>${cosmetics}</div>
    <div class="card"><h3>Recent Matches</h3><div style="display:flex;flex-direction:column;gap:6px">${history}</div></div>
    <div class="card"><h3>Data</h3><p class="muted">${prog.store.persistent ? 'Your progress is stored in this browser (LocalStorage). It never leaves your device.' : 'LocalStorage is unavailable, so progress lasts only for this session.'}</p><button class="btn danger small" data-action="reset-progress">Reset all progress</button></div>`;
}

/* ------------------------------------------------------------------ */
/* Results                                                              */
/* ------------------------------------------------------------------ */

export function renderResults(result, summary, prog) {
  const win = result.won;
  const c = CHAMPIONS[result.champion];
  const stat = (label, v) => `<div class="stat"><b>${v}</b><small>${label}</small></div>`;
  const rows = result.roster.map((r) =>
    `<tr class="team-${r.team}${r.isPlayer ? ' me' : ''}"><td>${escapeHtml(r.name)} <span class="muted">(${CHAMPIONS[r.champId].name})</span></td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.assists}</td><td>${r.damage}</td><td>${r.healing}</td></tr>`).join('');
  const lvUp = summary.levelAfter > summary.levelBefore ? `<div class="levelup">⬆ Level ${summary.levelBefore} → ${summary.levelAfter}!</div>` : '';
  const mUp = summary.masteryAfter > summary.masteryBefore ? `<div class="levelup">⬆ ${c.name} mastery rank ${summary.masteryAfter}!</div>` : '';
  const chips = [
    ...summary.newAchievements.map((a) => `<span class="unlock-chip">★ Achievement: ${a.name}</span>`),
    ...summary.newCosmetics.map((x) => `<span class="unlock-chip">✦ Unlocked: ${x.name}</span>`),
    ...summary.completedChallenges.map((x) => `<span class="unlock-chip">✔ Challenge: ${x.name} (+${x.xp} XP)</span>`),
  ].join('');
  const lv = prog.levelInfo;

  el('results-body').innerHTML = `
    <div class="banner ${win ? 'win' : 'lose'}"><h2>${win ? 'Victory' : 'Defeat'}</h2>
      <p class="muted">${result.modeId === 'quick' ? '2-Minute Quick Match' : 'Standard Match'} · ${getRealm(result.realm).arenaName} · ${getRealm(result.realm).name}</p>
      <p>${REASON_TEXT[result.reason] || ''} ${win ? 'The Relic is yours.' : 'The Hollow Court drains the Relic…'}</p>
      <p class="muted">Final attunement — Dawnbound ${result.attunement[0]}% · Hollow Court ${result.attunement[1]}% · ${formatTime(result.duration)} elapsed</p></div>
    <div class="card"><h3>Your Performance — ${c.name}</h3><div class="grid four">
      ${stat('Defeated', result.kills)}${stat('Deaths', result.deaths)}${stat('Assists', result.assists)}${stat('Damage dealt', result.damage)}
      ${stat('Damage taken', result.damageTaken)}${stat('Healed / shielded', result.healing)}${stat('Relic attuned (s)', Math.round(result.captureSeconds))}${stat('Contested (s)', Math.round(result.contestSeconds))}
    </div></div>
    <div class="card"><h3>Scoreboard</h3><div style="overflow-x:auto"><table class="score-table"><tr><th>Champion</th><th>K</th><th>D</th><th>A</th><th>Damage</th><th>Heal</th></tr>${rows}</table></div></div>
    <div class="card"><h3>Rewards</h3>
      ${summary.xp.parts.map((p) => `<div class="xp-part"><span>${p.label}</span><b>+${p.xp} XP</b></div>`).join('')}
      ${summary.challengeXp ? `<div class="xp-part"><span>Challenges</span><b>+${summary.challengeXp} XP</b></div>` : ''}
      <div class="xp-part"><span><b>Total</b></span><b>+${summary.xp.total + summary.challengeXp} XP</b></div>
      ${lvUp}${mUp}
      <div class="xpbar" style="margin:8px 0 2px"><div class="xpfill" style="width:${Math.round(lv.ratio * 100)}%"></div></div>
      <small class="muted">Level ${lv.level}${lv.needed ? ` · ${lv.into}/${lv.needed} XP` : ''}</small>
      <div style="margin-top:8px">${chips}</div>
      ${summary.persisted ? '' : '<p class="muted">⚠ Progress could not be saved to this browser (storage unavailable).</p>'}
    </div>
    <div class="row">
      <button class="btn primary big" data-action="play-again">Play Again</button>
      <button class="btn" data-action="to-select">Change Champion</button>
      <button class="btn" data-action="to-realms">Change Realm</button>
      <button class="btn ghost" data-action="back-title">Main Menu</button>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* HUD                                                                  */
/* ------------------------------------------------------------------ */

export class Hud {
  constructor() {
    this.buttons = {};
    document.querySelectorAll('#abilities .ab').forEach((b) => { this.buttons[b.dataset.slot] = b; });
    this.announceTimer = 0;
    this.cache = {};
  }

  /** Sets icons and keys for the chosen champion. */
  setup(champ, realm = null, modeId = 'standard') {
    if (realm) el('realm-label').textContent = `${modeId === 'quick' ? '⚡ QUICK MATCH · 2:00 · ' : ''}${realm.name} · ${realm.mechanicName}`;
    for (const slot of ABILITY_SLOTS) {
      const b = this.buttons[slot];
      b.querySelector('.ab-icon').textContent = champ.abilities[slot].icon;
      b.title = `${champ.abilities[slot].name} — ${champ.abilities[slot].desc}`;
      b.setAttribute('aria-label', champ.abilities[slot].name);
    }
    this.buttons.basic.title = champ.basic.name;
    el('player-name').textContent = `${champ.name} — ${champ.title}`;
    this.cache = {};
    el('announcer').classList.remove('show');
  }

  set(id, prop, value) {
    const key = `${id}.${prop}`;
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    const e = el(id);
    if (prop === 'text') e.textContent = value;
    else if (prop === 'width') e.style.width = value;
    else if (prop === 'class') e.className = value;
  }

  announce(text, tone = 'good') {
    const a = el('announcer');
    a.textContent = text;
    a.className = `show ${tone}`;
    this.announceTimer = 2.6;
  }

  setCountdown(text) {
    const c = el('countdown');
    if (c.textContent === text) return;
    c.textContent = text;
    c.classList.remove('pop');
    void c.offsetWidth; // restart the CSS animation
    if (text) c.classList.add('pop');
  }

  update(match, dt) {
    const p = match.player;
    const r = match.relic;
    if (this.announceTimer > 0) {
      this.announceTimer -= dt;
      if (this.announceTimer <= 0) el('announcer').classList.remove('show');
    }

    this.set('score-0', 'text', String(match.teamStat(0, 'kills')));
    this.set('score-1', 'text', String(match.teamStat(1, 'kills')));
    const left = Math.max(0, match.config.timeLimit - match.time);
    this.set('timer', 'text', formatTime(left));
    this.set('timer', 'class', left < 30 && match.state === 'running' ? 'low' : '');
    this.set('bar-0', 'width', `${r.progress[0].toFixed(1)}%`);
    this.set('bar-1', 'width', `${r.progress[1].toFixed(1)}%`);
    this.set('bar-0-text', 'text', `Dawnbound ${Math.floor(r.progress[0])}%`);
    this.set('bar-1-text', 'text', `Hollow Court ${Math.floor(r.progress[1])}%`);

    const statusText = {
      idle: 'Astral Relic — unclaimed. Step into the circle!',
      contested: `Relic contested! (${r.inside[0]} vs ${r.inside[1]})`,
      'attuning-player': `Attuning the Relic… ${r.inside[0]} champion${r.inside[0] > 1 ? 's' : ''} inside`,
      'attuning-enemy': `Hollow Court draining the Relic! (${r.inside[1]} inside)`,
    }[r.status];
    this.set('relic-status', 'text', statusText);
    this.set('relic-status', 'class', r.status === 'contested' ? 'contested' : r.status === 'attuning-player' ? 'good' : r.status === 'attuning-enemy' ? 'bad' : '');

    // player health
    const ratio = Math.max(0, p.hp / p.maxHp);
    this.set('hp-fill', 'width', `${(ratio * 100).toFixed(1)}%`);
    this.set('hp-fill', 'class', ratio < 0.3 ? 'low' : '');
    const sh = totalShield(p);
    this.set('shield-fill', 'width', `${Math.min(100, (sh / p.maxHp) * 100).toFixed(1)}%`);
    this.set('hp-text', 'text', `${Math.ceil(p.hp)} / ${p.maxHp}${sh > 0 ? ` (+${Math.round(sh)})` : ''}`);
    const tags = [];
    for (const s of p.status) {
      if (['stun', 'root', 'slow', 'stealth', 'dr', 'haste', 'empower', 'burn', 'chilled', 'shocked'].includes(s.type)) tags.push(`${s.type} ${s.remaining.toFixed(1)}s`);
    }
    if (p.temper > 0) tags.push(`Tempered x${p.temper}`);
    this.set('status-line', 'text', tags.join(' · '));

    // ability buttons
    for (const slot of ['basic', ...ABILITY_SLOTS]) {
      const b = this.buttons[slot];
      const cd = p.cd[slot];
      const max = slot === 'basic' ? p.champ.basic.cooldown : p.champ.abilities[slot].cooldown;
      const frac = cd > 0 ? Math.min(1, cd / max) : 0;
      const cdEl = b.querySelector('.cd');
      if (cdEl) {
        cdEl.style.setProperty('--cd', frac.toFixed(3));
        b.querySelector('.cd-text').textContent = cd > 0.05 && slot !== 'basic' ? (cd >= 10 ? Math.ceil(cd) : cd.toFixed(1)) : '';
      }
      b.classList.toggle('cooling', cd > 0 && slot !== 'basic');
      // Screen-reader state: name + readiness, updated only when the whole-second value changes.
      const label = slot === 'basic' ? p.champ.basic.name : p.champ.abilities[slot].name;
      const state = !p.alive ? 'unavailable' : cd > 0.05 && slot !== 'basic' ? `recharging, ${Math.ceil(cd)} seconds` : 'ready';
      const ariaKey = `${slot}.aria`;
      if (this.cache[ariaKey] !== state) {
        this.cache[ariaKey] = state;
        b.setAttribute('aria-label', `${label}, ${state}`);
        b.setAttribute('aria-disabled', String(state !== 'ready'));
      }
      b.classList.toggle('disabled', !p.alive || (!canAct(p) && p.alive));
      if (slot === 'ult') b.classList.toggle('ult-ready', cd <= 0 && p.alive);
    }

    // respawn
    const ro = el('respawn-overlay');
    ro.classList.toggle('hidden', p.alive || match.state === 'ended');
    if (!p.alive) this.set('respawn-time', 'text', String(Math.max(1, Math.ceil(p.respawnTimer))));

    // countdown
    if (match.state === 'countdown') {
      const n = Math.ceil(match.countdown - 0.5);
      this.setCountdown(n > 0 ? String(n) : 'FIGHT!');
    } else if (this.cache['countdown.done'] !== true) {
      this.cache['countdown.done'] = true;
      setTimeout(() => this.setCountdown(''), 700);
    }
  }
}
