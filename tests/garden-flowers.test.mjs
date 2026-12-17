import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, Vector3 } from 'three';
import { createGardenFlowers } from '../src/lib/garden-flowers.ts';

test('five deterministic flower clusters leave the trunk clear and stay below the crown', () => {
  const first = createGardenFlowers(), second = createGardenFlowers();
  try {
    assert.equal(first.group.children.length, 5);
    const meshes = [], copies = [];
    first.group.traverse(object => { if (object.isMesh) meshes.push(object); });
    second.group.traverse(object => { if (object.isMesh) copies.push(object); });
    assert.equal(meshes.length, 15, 'one stem, petal and center batch per cluster');
    assert.equal(meshes.filter(mesh => mesh.material.transparent).length, 5);
    let vertices = 0;
    first.group.updateMatrixWorld(true);
    meshes.forEach((mesh, index) => {
      const geometry = mesh.geometry, positions = geometry.getAttribute('position');
      vertices += positions.count;
      assert.deepEqual(positions.array, copies[index].geometry.getAttribute('position').array);
      for (const attribute of Object.values(geometry.attributes)) assert.ok(attribute.array.every(Number.isFinite));
      assert.ok(geometry.index.array.every(i => i >= 0 && i < positions.count));
      const bounds = new Box3().setFromObject(mesh);
      assert.ok(bounds.max.y < 1.55 && bounds.min.y > -.02, 'flowers sit in grass below the branches');
      assert.ok(bounds.min.x > .45 || bounds.max.x < -.45, 'leave the trunk exposed');
    });
    assert.ok(vertices < 30000, 'small flower patch keeps a bounded geometry budget');
    for (const cluster of first.group.children) {
      const [stem, petals, centers] = cluster.children;
      const tips = new Map();
      const wind = stem.geometry.getAttribute('flowerBend');
      for (let i = 0; i < wind.count; i++) {
        if (wind.getX(i) === 1) tips.set(wind.getZ(i), wind.getW(i));
      }
      for (const mesh of [petals, centers]) {
        const bend = mesh.geometry.getAttribute('flowerBend');
        for (let i = 0; i < bend.count; i++) {
          assert.equal(bend.getX(i), 1);
          assert.equal(bend.getY(i), 0);
          assert.equal(bend.getW(i), tips.get(bend.getZ(i)), 'heads follow their own stem');
        }
      }
    }
  } finally { first.dispose(); second.dispose(); }
});

test('flower heads remain distinct in the front view throughout a breeze', () => {
  const flowers = createGardenFlowers();
  try {
    const pitch = Math.atan2(3.2, 18);
    const heads = flowers.group.children.flatMap(cluster => {
      const petals = cluster.children[1];
      const wind = petals.geometry.getAttribute('flowerBend');
      const geometry = petals.geometry.clone().rotateX(pitch);
      const positions = geometry.getAttribute('position');
      const boxes = new Map();
      for (let i = 0; i < positions.count; i++) {
        const phase = wind.getZ(i);
        if (!boxes.has(phase)) boxes.set(phase, { box: new Box3(), amplitude: wind.getW(i) });
        boxes.get(phase).box.expandByPoint(new Vector3().fromBufferAttribute(positions, i));
      }
      geometry.dispose();
      return Array.from(boxes, ([phase, { box: { min, max }, amplitude }]) => ({
        x: (min.x + max.x) / 2, y: (min.y + max.y) / 2,
        rx: (max.x - min.x) / 2, ry: (max.y - min.y) / 2,
        phase, amplitude,
      }));
    });
    assert.equal(heads.length, 26);
    // Approximate the outline by a projected ellipse, including the shader's depth drift.
    for (let t = 0; t < 8; t += .125) {
      const poses = heads.map(head => {
        const p = t * Math.PI / 4 - head.phase;
        const dx = head.amplitude * (Math.sin(p) + .24 * Math.sin(2 * p + .8));
        return { ...head, x: head.x + dx, y: head.y - .3 * dx * Math.sin(pitch) };
      });
      for (const [i, a] of poses.entries()) for (const b of poses.slice(i + 1)) {
        const gap = Math.hypot((a.x - b.x) / (a.rx + b.rx), (a.y - b.y) / (a.ry + b.ry));
        assert.ok(gap > 1.05, `crowded flower heads at x=${a.x} and ${b.x}, t=${t}`);
      }
    }
  } finally { flowers.dispose(); }
});

test('petals and stems share the wind clock, support reduced motion and release all resources', () => {
  const flowers = createGardenFlowers(), materials = new Set(), geometries = new Set();
  flowers.group.traverse(object => {
    if (object.isMesh) { materials.add(object.material); geometries.add(object.geometry); }
  });
  const shaders = [...materials].map(material => {
    const shader = { uniforms: {}, vertexShader: '#include <beginnormal_vertex>\n#include <begin_vertex>',
      fragmentShader: '#include <lights_fragment_end>' };
    material.onBeforeCompile(shader, null);
    return shader;
  });
  flowers.update(2.5);
  for (const shader of shaders) assert.equal(shader.uniforms.flowerTime.value, 2.5);
  flowers.setMotion(false);
  for (const shader of shaders) assert.equal(shader.uniforms.flowerStrength.value, 0);
  flowers.setMotion(true);
  for (const shader of shaders) {
    assert.equal(shader.uniforms.flowerTime.value, 2.5);
    assert.equal(shader.uniforms.flowerStrength.value, 1);
  }
  let disposed = 0;
  for (const resource of [...materials, ...geometries]) resource.addEventListener('dispose', () => disposed++);
  flowers.dispose();
  assert.equal(disposed, materials.size + geometries.size);
  assert.equal(flowers.group.children.length, 0);
});
