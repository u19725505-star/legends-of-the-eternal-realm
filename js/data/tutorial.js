/**
 * Tutorial steps ("Training at the Observatory"). Each step shows a hint and
 * completes when `done(match, ctx)` becomes true. Hints have a touch and a
 * keyboard variant. Pure data + predicates, so the sequence is unit-testable.
 */

export const TUTORIAL_STEPS = [
  {
    id: 'move',
    title: 'Move',
    keys: 'Move with W A S D (or the arrow keys).',
    touch: 'Touch and drag on the left side of the screen to move.',
    done: (m, c) => Math.hypot(m.player.x - c.startX, m.player.y - c.startY) > 160,
  },
  {
    id: 'relic',
    title: 'Find the Relic',
    keys: 'Walk into the glowing circle at the centre of the arena. It is the Astral Relic.',
    touch: 'Walk into the glowing circle at the centre. It is the Astral Relic (follow the arrow).',
    done: (m) => m.relic.inside[0] > 0,
  },
  {
    id: 'attune',
    title: 'Attune the Relic',
    keys: 'Stay in the circle with no enemy inside. Your blue bar fills — reach 100% to win. Kills do not win the match.',
    touch: 'Stay in the circle with no enemy inside. Your blue bar fills — reach 100% to win. Kills do not win the match.',
    done: (m) => m.relic.progress[0] >= 15,
  },
  {
    id: 'attack',
    title: 'Attack',
    keys: 'Aim with the mouse and hold the left mouse button (or Space) to attack. Clear enemies out of the circle.',
    touch: 'Hold the big attack button — it auto-aims at the nearest enemy.',
    done: (m, c) => c.attacks >= 3,
  },
  {
    id: 'ability',
    title: 'Use an ability',
    keys: 'Press Q, E or F to cast your three abilities. Cooldowns show on the buttons.',
    touch: 'Tap an ability button. Drag from it to aim manually.',
    done: (m) => m.player.stats.abilitiesCast >= 2,
  },
  {
    id: 'ultimate',
    title: 'Unleash your ultimate',
    keys: 'Press R to cast your ultimate — a powerful ability with a long cooldown.',
    touch: 'Tap the glowing ultimate button at the top of the ability arc.',
    done: (m) => m.player.stats.ultimatesCast >= 1,
  },
  {
    id: 'finish',
    title: 'Win by the Relic',
    keys: 'Well done! Keep the circle clear of enemies and fill your bar to 100% — or use Esc to pause and leave.',
    touch: 'Well done! Keep the circle clear of enemies and fill your bar to 100% — or pause to leave.',
    done: (m, c) => c.finishTimer >= 8,
  },
];

/** Tracks tutorial progress against a running match. */
export class TutorialTracker {
  constructor(match, steps = TUTORIAL_STEPS) {
    this.steps = steps;
    this.index = 0;
    this.ctx = { startX: match.player.x, startY: match.player.y, attacks: 0, finishTimer: 0 };
    this.lastAtk = 0;
    this.complete = false;
  }

  get step() { return this.complete ? null : this.steps[this.index]; }

  /** Call once per frame. Returns true when the active step just advanced. */
  update(match, dt) {
    if (this.complete || match.state !== 'running') return false;
    const p = match.player;
    // count basic attacks by watching the attack animation restart
    if (p.atkAnim > this.lastAtk + 0.05) this.ctx.attacks += 1;
    this.lastAtk = p.atkAnim;
    if (this.step.id === 'finish') this.ctx.finishTimer += dt;
    if (this.step.done(match, this.ctx)) {
      this.index += 1;
      if (this.index >= this.steps.length) this.complete = true;
      return true;
    }
    return false;
  }
}
