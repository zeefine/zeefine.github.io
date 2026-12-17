import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGardenFrameGate, gardenResolution } from '../src/lib/garden-rendering.ts';
import { createGardenWindClock } from '../src/lib/garden-motion.ts';

test('ambient frames stay near 30 Hz without stretching the wind cycle or throttling interactions', () => {
  for (const hz of [24, 60, 90, 120, 144]) {
    const gate = createGardenFrameGate();
    const clock = createGardenWindClock();
    let frames = 0;
    for (let i = 0; i < hz * 8; i++) {
      const now = i * 1000 / hz;
      if (gate.due(now, false)) { frames++; clock.tick(now); }
    }
    assert.equal(frames, Math.min(30, hz) * 8);
    assert.ok(gate.due(8000, false));
    assert.equal(clock.tick(8000), 0);
    for (let i = 1; i < 50; i++) assert.ok(gate.due(8000 + i * 1000 / hz, true));
  }
});

test('no catch-up burst after a stall and no delay after resuming', () => {
  const gate = createGardenFrameGate();
  assert.ok(gate.due(1, false));
  assert.ok(!gate.due(12, false));
  assert.ok(gate.due(2000, false));
  assert.ok(!gate.due(2010, false));
  gate.reset();
  assert.ok(gate.due(2011, false));
});

test('pixel budgets retain mobile canvas detail and consistent world-space shadow softness', () => {
  const phone = gardenResolution(390, 351, 3);
  const desktop = gardenResolution(1360, 684, 2);
  assert.equal(phone.pixelRatio, 1.75);
  assert.equal(phone.shadowSize, 1024);
  assert.equal(desktop.shadowSize, 2048);
  assert.equal(phone.shadowRadius / phone.shadowSize, desktop.shadowRadius / desktop.shadowSize);
  for (const [w, h] of [[390, 351], [1024, 563], [1360, 684], [1360, 740]]) {
    for (const scale of [1, 1.5, 2, 3]) {
      const { pixelRatio } = gardenResolution(w, h, scale);
      assert.ok(pixelRatio >= 1 && pixelRatio <= Math.min(scale, 1.75));
      assert.ok(Math.floor(w * pixelRatio) * Math.floor(h * pixelRatio) <= 2_100_000);
    }
  }
});
