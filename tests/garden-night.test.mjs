import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ShaderLib } from 'three';
import { createGardenTree } from '../src/lib/garden-tree.ts';
import { GARDEN_GROWTH_STAGES } from '../src/lib/garden-growth.ts';
import { createGardenGrass } from '../src/lib/garden-grass.ts';
import { createGardenFlowers } from '../src/lib/garden-flowers.ts';

test('switching moonlight preserves watering, wind and leaf poses at every stage', () => {
  for (const stage of GARDEN_GROWTH_STAGES) {
    const tree = createGardenTree(stage);
    try {
      const { leaves } = tree.growthModel;
      const initial = leaves.instanceMatrix.array.slice();
      const day = leaves.material.emissive.getHex();
      tree.updateMotion(3.5);
      tree.setWateringTime(.85);
      // A newly grown tree can inherit night mode before its first render.
      tree.setDark(true);
      const shader = { ...ShaderLib.physical, uniforms: {} };
      leaves.material.onBeforeCompile(shader, null);
      const { moonlight, wateringTime, leafMotionTime } = shader.uniforms;
      assert.equal(moonlight.value, 1);
      assert.notEqual(leaves.material.emissive.getHex(), day);
      tree.setDark(false);
      assert.equal(moonlight.value, 0);
      assert.equal(leaves.material.emissive.getHex(), day);
      assert.equal(wateringTime.value, .85);
      assert.equal(leafMotionTime.value, 3.5);
      assert.deepEqual(leaves.instanceMatrix.array, initial);
    } finally { tree.dispose(); }
  }
});

test('night tints are reversible on the existing meadow and flower materials', () => {
  for (const layer of [createGardenGrass(), createGardenFlowers()]) {
    const materials = new Set();
    layer.group.traverse(object => { if (object.isMesh) materials.add(object.material); });
    const colors = () => Array.from(materials, m => [m.color.getHex(), m.emissive.getHex()]);
    try {
      const day = colors();
      layer.setDark(true);
      const night = colors();
      night.forEach((tint, i) => assert.notDeepEqual(tint, day[i]));
      layer.setDark(true);
      assert.deepEqual(colors(), night);
      layer.setDark(false);
      assert.deepEqual(colors(), day);
    } finally { layer.dispose(); }
  }
});
