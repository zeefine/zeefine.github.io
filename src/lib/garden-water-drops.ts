import * as THREE from 'three';
import { sampleSplash, sampleWaterDrop, wateringDrops, type WaterPoint } from './garden-watering-motion.ts';

/** A single reusable draw call; no particles or timers accumulate between clicks. */
export function createWaterDrops(targets: readonly WaterPoint[]) {
  const drops = wateringDrops(targets);
  const geometry = new THREE.SphereGeometry(1, 10, 10);
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const taper = 1 - .42 * Math.max(0, positions.getY(i));
    positions.setX(i, positions.getX(i) * taper);
    positions.setZ(i, positions.getZ(i) * taper);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshPhysicalMaterial({
    color: '#78b8e0', roughness: .17, metalness: 0, clearcoat: .72,
    emissive: '#368aca', emissiveIntensity: .38,
    transparent: true, opacity: .88, depthWrite: false,
  });
  // On a tall crown some drops enter from outside the orthographic frame.
  material.onBeforeCompile = shader => {
    const varying = 'varying float waterEntry;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      waterEntry = smoothstep(0.0, .10, 1.0 - gl_Position.y / gl_Position.w);
    `);
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      diffuseColor.a *= waterEntry;
    `);
  };
  // Reserve two smaller splash beads per impact. Pack only live instances.
  const mesh = new THREE.InstancedMesh(geometry, material, drops.length * 2);
  mesh.count = 0;
  mesh.name = 'Watering drops';
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pose = new THREE.Object3D();
  function place(x: number, y: number, z: number, radius: number, stretch: number) {
    pose.position.set(x, y, z);
    pose.scale.set(radius, radius * stretch, radius);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, pose.matrix);
  }
  const impacts = drops.map(drop => drop.delay + drop.duration);
  return {
    mesh,
    firstImpact: impacts.length ? Math.min(...impacts) : 0,
    lastImpact: Math.max(0, ...impacts),
    update(seconds: number) {
      mesh.count = 0;
      if (seconds >= 0) {
        drops.forEach((drop, index) => {
          const { x, y, scale, stretch } = sampleWaterDrop(drop, seconds);
          if (scale > 0) place(x, y, drop.target[2], drop.radius * scale, stretch);
          if (index % 2 !== 0) return;
          for (let side = -1; side <= 1; side += 2) {
            const bead = sampleSplash(drop, seconds, side);
            if (bead && bead.radius > 0) place(bead.x, bead.y, bead.z, bead.radius, 1);
          }
        });
      }
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { mesh.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose(); },
  };
}
