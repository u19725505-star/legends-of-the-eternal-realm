// Audio unlock robustness (iOS Safari): a fake AudioContext stands in for the browser. Not a real-device audio test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioManager } from '../js/core/audio.js';

function fakeContext(initialState, resumeImpl) {
  class FakeAudioContext {
    constructor() {
      this.state = initialState;
      this.sampleRate = 8000;
      this.currentTime = 0;
      this.destination = {};
      FakeAudioContext.instances.push(this);
      this.resumeCalls = 0;
    }
    createGain() { return { gain: { value: 1 }, connect(n) { return n; } }; }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    resume() { this.resumeCalls++; return resumeImpl.call(this); }
  }
  FakeAudioContext.instances = [];
  return FakeAudioContext;
}

async function withAudioContext(AC, fn) {
  const prev = globalThis.AudioContext;
  globalThis.AudioContext = AC;
  try { await fn(); } finally { globalThis.AudioContext = prev; }
}

test("unlock resumes a context in 'suspended' and in iOS's 'interrupted' state, but not a running one", async () => {
  for (const [state, expected] of [['suspended', 1], ['interrupted', 1], ['running', 0]]) {
    const AC = fakeContext(state, function resume() { this.state = 'running'; return Promise.resolve(); });
    await withAudioContext(AC, () => {
      const a = new AudioManager();
      a.unlock();
      assert.equal(AC.instances[0].resumeCalls, expected, state);
    });
  }
});

test('a rejected resume() is swallowed (it must never reach the global fatal-error handler)', async () => {
  const rejections = [];
  const onRejection = (e) => rejections.push(e);
  process.on('unhandledRejection', onRejection);
  const AC = fakeContext('suspended', () => Promise.reject(new Error('NotAllowedError')));
  await withAudioContext(AC, async () => {
    const a = new AudioManager();
    assert.doesNotThrow(() => { a.unlock(); a.unlock(); });
    assert.ok(a.ctx, 'context kept so a later gesture can retry');
    await new Promise((r) => setTimeout(r, 20));
  });
  process.off('unhandledRejection', onRejection);
  assert.deepEqual(rejections, []);
});

test('unlock is safe repeatedly and without any Web Audio support', async () => {
  const a = new AudioManager();
  const prev = globalThis.AudioContext;
  const prevWebkit = globalThis.webkitAudioContext;
  globalThis.AudioContext = undefined;
  globalThis.webkitAudioContext = undefined;
  try {
    assert.doesNotThrow(() => { a.unlock(); a.play('hit'); a.startAmbient('stormcrown'); });
    assert.equal(a.ctx, null);
  } finally {
    globalThis.AudioContext = prev;
    globalThis.webkitAudioContext = prevWebkit;
  }
});
