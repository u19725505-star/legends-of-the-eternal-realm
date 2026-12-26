import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { SOUNDS } from '../js/core/audio.js';
import { AUDIO_EVENTS, SILENT_EVENTS, soundsFor } from '../js/core/audio-events.js';
import { REALMS } from '../js/data/realms.js';
import { DT, startedMatch } from './helpers.mjs';

const gameDir = new URL('../js/game/', import.meta.url);
const emitted = () => {
  const out = new Set();
  for (const f of readdirSync(gameDir).filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(new URL(f, gameDir), 'utf8');
    for (const m of src.matchAll(/\bemit\('([A-Za-z]+)'/g)) out.add(m[1]);
  }
  return out;
};
const everywhere = { player: null, near: () => true, chance: () => true };

test('every event type the simulation emits has a sound or is deliberately silent', () => {
  const types = emitted();
  assert.ok(types.size >= 15, 'the scan should find the game events');
  for (const t of types) {
    assert.ok(t in AUDIO_EVENTS || t in SILENT_EVENTS, `event "${t}" has neither a sound mapping nor a SILENT_EVENTS reason`);
  }
  for (const t of Object.keys(SILENT_EVENTS)) {
    assert.ok(types.has(t), `SILENT_EVENTS lists "${t}" which the game no longer emits`);
    assert.ok(!(t in AUDIO_EVENTS), `"${t}" is both mapped and silent`);
    assert.ok(SILENT_EVENTS[t].length > 10, 'a silent event needs a reason');
  }
  for (const t of Object.keys(AUDIO_EVENTS)) assert.ok(types.has(t), `AUDIO_EVENTS maps "${t}" which the game never emits`);
});

test('every sound name the mapping or the game loop uses exists in the synth', () => {
  const names = new Set();
  const unit = { x: 0, y: 0, isPlayer: true };
  const zone = (style, extra = {}) => ({ x: 0, y: 0, team: -1, delay: 1, style, burst: { damage: 10 }, ...extra });
  const samples = [
    { type: 'basic', unit, melee: true }, { type: 'basic', unit, melee: false },
    { type: 'hit', x: 0, y: 0 }, { type: 'cast', unit, slot: 'a1' }, { type: 'cast', unit, slot: 'ult' },
    { type: 'heal', target: unit }, { type: 'shield', target: unit }, { type: 'blink' },
    { type: 'bolt', pts: [{ x: 0, y: 0 }] }, { type: 'quake', x: 0, y: 0 },
    { type: 'zone', zone: zone('strike') }, { type: 'burst', zone: zone('strike') }, { type: 'burst', zone: zone('sunburst') },
    { type: 'burst', zone: zone('vent') }, { type: 'death', unit }, { type: 'respawn', unit },
    { type: 'announce', tone: 'bad' }, { type: 'announce', tone: 'good' },
    { type: 'end', winner: 0 }, { type: 'end', winner: 1 },
  ];
  for (const ev of samples) for (const n of soundsFor(ev, everywhere)) names.add(n);
  const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
  for (const m of main.matchAll(/audio\.play\('([a-z]+)'\)/g)) names.add(m[1]);
  for (const n of names) assert.ok(n in SOUNDS, `sound "${n}" is not defined in SOUNDS`);
  for (const n of ['zap', 'boom', 'warn', 'thunder']) assert.ok(names.has(n), `"${n}" should be used by some event`);
});

test('a forfeit is silent but a decided match plays the verdict sound', () => {
  assert.deepEqual(soundsFor({ type: 'end', reason: 'forfeit', winner: 1 }, everywhere), []);
  assert.deepEqual(soundsFor({ type: 'end', reason: 'relic', winner: 0 }, everywhere), ['victory']);
  assert.deepEqual(soundsFor({ type: 'end', reason: 'relic', winner: 1 }, everywhere), ['defeat']);
});

test('realm hazards are audible in play: Stormcrown lightning and Ironhold vents', () => {
  const heard = (realmId, seconds) => {
    const realm = REALMS.find((r) => r.id === realmId);
    const m = startedMatch('auren', { arena: realm.arena, autopilot: true });
    const got = new Set();
    const ctx = { player: m.player, near: () => true, chance: () => true };
    for (let i = 0; i < seconds * 60 && m.state !== 'ended'; i++) {
      m.update(DT, null);
      for (const ev of m.events) for (const n of soundsFor(ev, ctx)) got.add(n);
      m.events.length = 0;
    }
    return got;
  };
  const storm = heard('stormcrown', 90);
  assert.ok(storm.has('warn') && storm.has('thunder'), `stormcrown heard: ${[...storm]}`);
  const iron = heard('ironhold', 90);
  assert.ok(iron.has('warn') && iron.has('boom'), `ironhold heard: ${[...iron]}`);
});
