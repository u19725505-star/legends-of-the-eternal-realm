import test from 'node:test';
import assert from 'node:assert/strict';

import { Match, MATCH_CONFIG, QUICK_MATCH_CONFIG } from '../js/game/match.js';

test('standard matches retain the original six-minute rules', () => {
  const match = new Match({ playerChampId: 'auren', seed: 7 });
  assert.equal(match.modeId, 'standard');
  assert.equal(match.config.timeLimit, MATCH_CONFIG.timeLimit);
  assert.equal(match.config.timeLimit, 360);
  assert.equal(match.config.baseCaptureRate, MATCH_CONFIG.baseCaptureRate);
});

test('quick matches use a two-minute clock and faster objective pacing', () => {
  const match = new Match({ playerChampId: 'auren', modeId: 'quick', seed: 7 });
  assert.equal(match.modeId, 'quick');
  assert.equal(match.config.timeLimit, QUICK_MATCH_CONFIG.timeLimit);
  assert.equal(match.config.timeLimit, 120);
  assert.equal(match.config.baseCaptureRate, QUICK_MATCH_CONFIG.baseCaptureRate);
  assert.equal(match.config.countdown, MATCH_CONFIG.countdown);
});

test('quick-match metadata is carried into the final result', () => {
  const match = new Match({ playerChampId: 'auren', modeId: 'quick', seed: 7 });
  match.end(0, 'forfeit');
  assert.equal(match.result.modeId, 'quick');
  assert.equal(match.result.reason, 'forfeit');
});
