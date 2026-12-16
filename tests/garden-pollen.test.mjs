import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { createGardenPollen } from '../src/lib/garden-pollen.ts';
import { createGardenWindClock } from '../src/lib/garden-motion.ts';

test('pollen uses one fixed point cloud and follows the eight-second wind clock', () => {
  const pollen = createGardenPollen();
  const { geometry, material } = pollen.points;
  const { phase, pixelScale, shade } = material.uniforms;
  const positions = geometry.getAttribute('position');
  const clock = createGardenWindClock();
  try {
    assert.equal(positions.count, 42);
    assert.equal(geometry.getAttribute('seed').count, positions.count);
    assert.equal(material.depthWrite, false);
    const initial = positions.array.slice();
    pollen.update(clock.tick(0));
    assert.equal(phase.value, 0);
    pollen.update(clock.tick(2000));
    assert.equal(phase.value, Math.PI / 2);
    clock.suspend();
    pollen.update(clock.tick(23000));
    assert.equal(phase.value, Math.PI / 2);
    clock.seek(8);
    pollen.update(clock.seconds);
    assert.equal(phase.value, 0);
    assert.deepEqual(positions.array, initial);
    pollen.resize(390, 2);
    const mobileSize = pixelScale.value;
    pollen.resize(1280, 2);
    assert.ok(mobileSize > 0 && mobileSize < pixelScale.value);
    pollen.update(3);
    const phaseBeforeSwitch = phase.value;
    pollen.setDark(true);
    assert.equal(material.uniforms.night.value, 1);
    const night = shade.value.getHex();
    pollen.setDark(false);
    assert.equal(material.uniforms.night.value, 0);
    assert.equal(phase.value, phaseBeforeSwitch);
    assert.equal(pollen.points.material, material);
    assert.equal(pollen.points.geometry, geometry);
    assert.notEqual(shade.value.getHex(), night);
  } finally { pollen.dispose(); }
});

test('pollen releases its geometry and shader on scene teardown', () => {
  const pollen = createGardenPollen();
  const scene = new Scene();
  scene.add(pollen.points);
  let disposed = 0;
  for (const resource of [pollen.points.geometry, pollen.points.material]) {
    resource.addEventListener('dispose', () => disposed++);
  }
  pollen.dispose();
  assert.equal(disposed, 2);
  assert.equal(scene.children.length, 0);
});
