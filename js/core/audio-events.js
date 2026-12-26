/**
 * Which game event plays which sound. Pure data and functions (no WebAudio), so it can be tested headless:
 * tests/audio-coverage.test.mjs checks that every event type the simulation emits is either mapped here or listed in
 * SILENT_EVENTS on purpose, and that every sound name used here exists in the synth's SOUNDS table.
 */

const NEUTRAL_TEAM = -1;

/**
 * Event type -> function returning the sound names to play (empty array = nothing this time).
 * `ctx` = { player, near(x, y) -> bool, chance(p) -> bool } supplied by the game loop.
 */
export const AUDIO_EVENTS = {
  basic: (ev, c) => (c.near(ev.unit.x, ev.unit.y) ? [ev.melee ? 'swing' : 'shoot'] : []),
  hit: (ev, c) => (c.near(ev.x, ev.y) ? ['hit'] : []),
  cast: (ev, c) => (c.near(ev.unit.x, ev.unit.y) ? [ev.slot === 'ult' ? 'ult' : 'cast'] : []),
  heal: (ev, c) => (ev.target && ev.target.isPlayer && c.chance(0.2) ? ['heal'] : []),
  shield: (ev, c) => (c.near(ev.target.x, ev.target.y) ? ['shield'] : []),
  blink: () => ['blink'],
  bolt: (ev, c) => (ev.pts && ev.pts.length && c.near(ev.pts[ev.pts.length - 1].x, ev.pts[ev.pts.length - 1].y) ? ['zap'] : []),
  quake: (ev, c) => (c.near(ev.x, ev.y) ? ['boom'] : []),
  zone: (ev, c) => {
    const z = ev.zone;
    // Neutral hazards (lightning, vents, Sunburst) always show a telegraph first: give it a warning tick.
    return z && z.team === NEUTRAL_TEAM && z.delay > 0 && c.near(z.x, z.y) ? ['warn'] : [];
  },
  burst: (ev, c) => {
    const z = ev.zone;
    if (!z || !c.near(z.x, z.y)) return [];
    if (z.style === 'strike') return ['thunder'];
    if (z.style === 'sunburst') return ['relic', 'boom'];
    return z.burst && (z.burst.damage || z.burst.knock) ? ['boom'] : [];
  },
  death: (ev, c) => [ev.unit.isPlayer || ev.killer === c.player ? 'death' : 'hit'],
  respawn: (ev) => (ev.unit.isPlayer ? ['respawn'] : []),
  announce: (ev) => [ev.tone === 'bad' ? 'alert' : 'relic'],
  end: (ev) => (ev.reason === 'forfeit' ? [] : [ev.winner === 0 ? 'victory' : 'defeat']),
};

/** Events that are deliberately silent, with the reason (sound comes from a neighbouring event or it is purely visual). */
export const SILENT_EVENTS = {
  ring: 'visual shockwave; the cast, quake or burst event carries the sound',
  damage: 'every damage instance already raises hit (or death); a second sound would double up',
  projectileEnd: 'visual only (impact flash); the hit event carries the sound',
  channelTick: 'repeated visual pulses of a channelled ability; the cast sound plays once at the start',
};

/** Sound names to play for an event (an empty array when the event is silent or too far away). */
export function soundsFor(ev, ctx) {
  const fn = AUDIO_EVENTS[ev.type];
  return fn ? fn(ev, ctx) : [];
}
