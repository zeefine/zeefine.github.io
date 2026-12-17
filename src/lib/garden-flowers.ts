import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { createFlowerHead, type FlowerKind } from './garden-flower-geometry.ts';
import { groundHeight } from './garden-grass.ts';

// Place heads in the front view. Stems grow out of the slope and curve towards
// these X coordinates, so varying the lean never closes a gap between flowers.
type FlowerPlacement = readonly [
  kind: FlowerKind, x: number, z: number, height: number, scale: number, stage?: 'bud',
];

export const FLOWER_CLUSTERS: readonly { seed: number; flowers: readonly FlowerPlacement[] }[] = [
  // A cool, loose spray on the high bank.
  { seed: 4816, flowers: [
    ['blue', -5.74, .68, .65, .83],
    ['blue', -4.99, .35, .84, 1.05],
    ['blue', -4.77, .98, .68, .96],
    ['ivory', -4.55, .28, .94, 1.06],
    ['pink', -4.21, .62, .84, .91, 'bud'],
  ] },
  // The tallest pink bloom sits outside the tips of the lowest branches.
  { seed: 553837820, flowers: [
    ['pink', -3.65, .66, 1.01, 1.1],
    ['ivory', -3.28, 1.14, .78, .86],
    ['blue', -2.99, .51, .87, 1.07],
    ['blue', -2.69, 1.05, .69, .94],
    ['blue', -2.39, .91, .66, 1, 'bud'],
  ] },
  // Leave open grass on both sides of the trunk.
  { seed: 791697981, flowers: [
    ['blue', -1.48, 1.18, .71, .82],
    ['pink', -1.09, .8, .83, .8],
    ['ivory', -.74, 1.07, .64, .82, 'bud'],
  ] },
  { seed: 2671743385, flowers: [
    ['blue', .86, .82, .76, .89],
    ['ivory', 1.24, .98, .76, .91],
    ['blue', 1.59, 1.17, .66, .84, 'bud'],
    ['pink', 2, .88, .79, .93],
    ['blue', 2.48, 1.21, .71, .96],
    ['blue', 2.77, .37, .8, 1.04],
    ['ivory', 3.18, .21, .88, 1.04],
  ] },
  { seed: 2448711613, flowers: [
    ['pink', 3.82, .81, .8, .82, 'bud'],
    ['blue', 4.08, 1.04, .65, 1.02],
    ['pink', 4.2, .38, 1.07, 1.03],
    ['ivory', 4.48, 1.03, .72, .94],
    ['blue', 4.7, .36, .9, .84],
    ['blue', 5.24, .71, .62, .84],
  ] },
];

function randomSource(seed: number) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

export function createGardenFlowers() {
  const group = new THREE.Group();
  group.name = 'garden-flowers';
  const time = { value: 0 }, strength = { value: 1 };
  const geometries: THREE.BufferGeometry[] = [];
  const stemMaterial = new THREE.MeshStandardMaterial({ color: '#839b62', emissive: '#323d22', roughness: .8, side: THREE.DoubleSide });
  const centerMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82 });
  const petalMaterial = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide,
    transparent: true, opacity: 1, depthWrite: false, roughness: .72, metalness: 0,
    clearcoat: .04, clearcoatRoughness: .85, sheen: .2, sheenColor: '#f5e7e7' });
  const materials = [stemMaterial, centerMaterial, petalMaterial];
  // All parts of one plant share a smooth bend. The head follows the stem tip,
  // without rotating the flower group or restarting the tree's wind clock.
  for (const material of materials) {
    material.onBeforeCompile = shader => {
      shader.uniforms.flowerTime = time;
      shader.uniforms.flowerStrength = strength;
      shader.vertexShader = `
        uniform float flowerTime;
        uniform float flowerStrength;
        attribute vec4 flowerBend;
        float flowerWind() {
          float p = flowerTime * 0.78539816339 - flowerBend.z;
          return flowerStrength * flowerBend.w * (sin(p) + 0.24 * sin(2.0 * p + 0.8));
        }
      ` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        objectNormal.y -= flowerWind() * flowerBend.y * (objectNormal.x + objectNormal.z * 0.3);
        objectNormal = normalize(objectNormal);
      `).replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float bend = flowerWind() * flowerBend.x;
        transformed.x += bend;
        transformed.z += bend * 0.3;
      `);
      if (material === petalMaterial) {
        // Keep folds and nodding blooms translucent in shade without washing out lit petals.
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          vec3 petalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
          reflectedLight.indirectDiffuse += max(vec3(0.0), diffuseColor.rgb * 0.48 - petalDiffuse);
        `);
      }
    };
    material.customProgramCacheKey = () => material === petalMaterial ? 'garden-petals-fill' : 'garden-flowers-v2';
  }
  function bendGeometry(geometry: THREE.BufferGeometry, height: number, phase: number, amplitude: number, rigidHead = false) {
    const positions = geometry.getAttribute('position');
    const bend: number[] = [];
    for (let i = 0; i < positions.count; i++) {
      const t = THREE.MathUtils.clamp(positions.getY(i) / height, 0, 1);
      // Smoothstep becomes a constant translation at the flower head; no hinge at the neck.
      bend.push(rigidHead ? 1 : t * t * (3 - 2 * t), rigidHead ? 0 : 6 * t * (1 - t) / height, phase, amplitude);
    }
    geometry.setAttribute('flowerBend', new THREE.Float32BufferAttribute(bend, 4));
    return geometry;
  }

  // The heads don't overlap in the fixed front view. Batch within a cluster
  // so the transparent petals still sort locally against the low branches.
  function batch(parts: THREE.BufferGeometry[], material: THREE.Material) {
    const geometry = mergeGeometries(parts);
    parts.forEach(part => part.dispose());
    if (!geometry) throw new Error('Cannot batch flower cluster');
    geometry.computeBoundingSphere();
    geometry.boundingSphere!.radius += .06;
    geometries.push(geometry);
    return new THREE.Mesh(geometry, material);
  }

  FLOWER_CLUSTERS.forEach((cluster, clusterIndex) => {
    const island = new THREE.Group();
    island.name = `flower-cluster-${clusterIndex + 1}`;
    group.add(island);
    const stems: THREE.BufferGeometry[] = [];
    const blooms: THREE.BufferGeometry[] = [];
    const centers: THREE.BufferGeometry[] = [];
    cluster.flowers.forEach(([kind, headX, z, height, scale, stage], index) => {
      // Each stem has its own seed so a change to one flower stays local.
      const random = randomSource(cluster.seed + index * 7919);
      const bud = stage === 'bud';
      const radius = (kind === 'pink' ? .25 : kind === 'ivory' ? .18 : .155) * (bud ? .65 : 1) * scale;
      const lean = (random() - .5) * .32;
      const x = headX - lean;
      const y = groundHeight(x, z) - .018;
      const phase = headX * .55 + index * .75;
      const amplitude = kind === 'pink' ? .024 : .035;
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(-lean * .25, height * .45, .025), new THREE.Vector3(lean, height, 0)]);
      const stemParts: THREE.BufferGeometry[] = [new THREE.TubeGeometry(curve, 10, .008, 5, false)];
      const foliage = randomSource(cluster.seed + 37 * index);
      for (let leaf = 0; leaf < (bud ? 2 : 3); leaf++) {
        const t = .26 + leaf * .17 + foliage() * .09, side = (leaf + index) % 2 ? 1 : -1;
        const base = curve.getPoint(t);
        const length = (.21 - leaf * .026) * (.78 + foliage() * .39);
        const leafGeometry = new THREE.PlaneGeometry(1, 1, 2, 5);
        const points = leafGeometry.getAttribute('position');
        for (let i = 0; i < points.count; i++) {
          const along = points.getY(i) + .5, across = points.getX(i);
          const arch = Math.sin(Math.PI * along);
          const width = length * .29 * arch * across;
          points.setXYZ(i, side * length * along + width * .5,
            length * (.48 * along + .21 * arch) - side * width, .05 * along + Math.abs(width) * .6);
        }
        leafGeometry.computeVertexNormals();
        leafGeometry.rotateZ((foliage() - .35) * side);
        leafGeometry.rotateY((foliage() - .5) * 1.7);
        leafGeometry.translate(base.x, base.y, base.z);
        stemParts.push(leafGeometry);
      }
      const stem = mergeGeometries(stemParts);
      stemParts.forEach(part => part.dispose());
      if (!stem) throw new Error('Cannot assemble flower stems');
      // Compute wind weights in stem-local space before baking the root offset.
      stems.push(bendGeometry(stem, height, phase, amplitude).translate(x, y, z));
      const { petals, center } = createFlowerHead(kind, radius, bud, random);
      const nodding = !bud && (index + clusterIndex) % 7 === 4;
      const tilt = bud ? .17 + random() * .32 : nodding ? 1.58 + random() * .18 : .72 + random() * .58;
      const pose = new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(tilt, (random() - .5) * .7, (random() - .5) * .75, 'YXZ'));
      pose.setPosition(headX, y + height, z);
      // Rotate the center and petals together, then translate the entire head
      // with the stem tip. A tilted face must not leave its pollen behind.
      petals.applyMatrix4(pose);
      blooms.push(bendGeometry(petals, height, phase, amplitude, true));
      if (center) {
        center.applyMatrix4(pose);
        centers.push(bendGeometry(center, height, phase, amplitude, true));
      }
    });
    island.add(batch(stems, stemMaterial), batch(blooms, petalMaterial));
    if (centers.length) island.add(batch(centers, centerMaterial));
  });
  return {
    group,
    setDark(dark: boolean) {
      stemMaterial.emissive.setHex(dark ? 0x132d30 : 0x323d22);
      petalMaterial.color.setHex(dark ? 0xeee7ff : 0xffffff);
      centerMaterial.emissive.setHex(dark ? 0x604620 : 0x000000);
    },
    update(seconds: number) { time.value = seconds; },
    setMotion(enabled: boolean) { strength.value = enabled ? 1 : 0; },
    dispose() { group.removeFromParent(); geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); group.clear(); },
  };
}
