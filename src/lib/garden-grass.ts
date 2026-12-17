import * as THREE from 'three';

// Independent of tree growth: a quiet, fixed patch around all three stages.
export const GRASS = { radiusX: 7.45875, radiusZ: 2.02, clumpsPerArea: 22, blades: 12, segments: 5,
  tipBend: .065, localBend: .018, period: 8 } as const;

function randomSource() {
  let seed = 9187;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function edge(angle: number) { return 1 + .065 * Math.sin(angle * 3 + .5) + .04 * Math.cos(angle * 5); }
// Bring the outer right slope in by about 5%, beyond the last clover patch.
function meadowX(x: number) {
  return x - .25 * Math.max(0, x - 6.25);
}

// Positive Z is the foreground. Scallop the near edge without changing the width.
function meadowDepth(x: number, z: number) {
  const front = THREE.MathUtils.smoothstep(z, 0, GRASS.radiusZ);
  return z * (1 + front * (.12 * Math.sin(1.55 * x) + .065 * Math.cos(2.8 * x + .9)));
}

/** Shared planting surface for grass, moss and flowers, in world coordinates. */
export function groundHeight(x: number, z: number) {
  const back = 1 - THREE.MathUtils.smoothstep(z, -1.65, .75);
  const left = Math.exp(-Math.pow((x + 4.35) / 2.15, 2));
  const right = Math.exp(-Math.pow((x - 2.65) / 1.7, 2));
  const ripple = .038 * Math.sin(1.9 * x + z) + .022 * Math.sin(3.35 * x - 1.6 * z);
  const slope = .065 + left * (.16 + .31 * back) + right * (.045 + .19 * back) + .065 * back;
  const root = .13 * Math.exp(-1.3 * (x * x + z * z));
  return Math.max(.025, slope + ripple + root) * (1 - THREE.MathUtils.smoothstep(Math.abs(x), 5.7, 7.9));
}

const grassWindHeader = `
uniform float grassTime;
uniform float grassMotion;
attribute vec3 grassBend;
float grassWave(float phase) {
  return ${GRASS.tipBend} * sin(6.28318530718 * grassTime / ${GRASS.period}.0 - phase)
    + ${GRASS.localBend} * sin(6.28318530718 * grassTime * 3.0 / ${GRASS.period}.0 + phase * 2.7);
}
`;

// Low trefoils in loose groups break up the vertical blades along the near lip.
// One mesh shares the grass shader. Each plant bends as a single stem.
function makeClover() {
  const random = randomSource();
  const positions: number[] = [], colors: number[] = [], bends: number[] = [], indices: number[] = [];
  const stem = new THREE.Color('#4d7743');
  const green = new THREE.Color('#377c48');
  const gold = new THREE.Color('#82a744');
  const tint = new THREE.Color();
  const patches = [
    [-5.6, 1.05, 6], [-3.75, 1.48, 9], [-2.9, 1.59, 4], [-.6, 1.55, 7],
    [.32, 1.75, 5], [2.25, 1.67, 10], [4.4, 1.3, 7], [5.85, .92, 5],
  ] as const;
  for (const [cx, cz, count] of patches) {
    for (let i = 0; i < count; i++) {
      const x = cx + (random() - .5) * .81;
      const z = meadowDepth(x, cz + (random() - .5) * .31);
      const y = groundHeight(x, z) - .018;
      const height = .2 + .18 * random();
      const lean = (random() - .5) * .17;
      const phase = x * .8 + z * .7 + random() * .65;
      const start = positions.length / 3;
      for (const t of [0, 1]) {
        for (const side of [-1, 1]) {
          positions.push(x + lean * t + side * .006, y + height * t, z);
          colors.push(stem.r, stem.g, stem.b);
          bends.push(t, phase, .35);
        }
      }
      indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
      const rotation = random() * Math.PI * 2;
      const tilt = .35 + random() * .45;
      const length = .064 + random() * .068;
      tint.copy(green).lerp(gold, random() * .85);
      for (let leaf = 0; leaf < 3; leaf++) {
        const angle = rotation + leaf * Math.PI * 2 / 3;
        const c = Math.cos(angle), s = Math.sin(angle);
        const center = positions.length / 3;
        // Slight fold along the midrib and a notch in the outer edge.
        for (const [u, v] of [[.55, 0], [0, 0], [.54, -.42], [.85, -.43], [1, -.2], [.9, 0],
          [1, .2], [.85, .43], [.54, .42]] as const) {
          const dx = length * (u * c - v * s);
          const dz = length * (u * s + v * c);
          positions.push(x + lean + dx, y + height - tilt * dz + length * (.22 * u + .36 * Math.abs(v)), z + dz);
          const shade = .58 + .5 * u;
          colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
          bends.push(1, phase, .35);
        }
        for (let k = 1; k <= 8; k++) indices.push(center, center + k, center + k % 8 + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('grassBend', new THREE.Float32BufferAttribute(bends, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** One merged grass mesh; only a shared time uniform changes each frame. */
export function createGardenGrass() {
  const group = new THREE.Group();
  group.name = 'garden-meadow';
  const random = randomSource();
  const positions: number[] = [], colors: number[] = [], bends: number[] = [], indices: number[] = [];
  const rootColor = new THREE.Color('#4b7045');
  const tipColors = ['#a4bf6a', '#bacc88', '#86af68', '#bdce83'].map(color => new THREE.Color(color));
  const haze = new THREE.Color('#d3deae');
  const foreground = new THREE.Color('#69985d');
  const color = new THREE.Color();
  function addClump(cx: number, cz: number, radius: number, bridge = false, heightScale = 1) {
    // Bake the soft contact shade into the bases, keeping the tips sunlit.
    const contact = 1 - THREE.MathUtils.smoothstep(Math.hypot(cx, cz), .18, 1.3);
    const fringe = THREE.MathUtils.smoothstep(radius, .7, 1.1);
    const count = Math.round(GRASS.blades * (1 - fringe * .7));
    const back = 1 - THREE.MathUtils.smoothstep(cz, -1.8, -.15);
    const front = THREE.MathUtils.smoothstep(cz, .6, 1.9);
    const patch = .5 + .3 * Math.sin(cx * 2 + cz) + .2 * Math.cos(cx * 3.8 - cz * 2.4);
    const height = (.23 + random() * .21) * (1 - fringe * .38) * (.81 + .35 * patch + .12 * back) * heightScale;
    const tipColor = tipColors[Math.floor(random() * tipColors.length)]!.clone()
      .lerp(haze, back * .58).lerp(foreground, front * .72);
    const phase = cx * .8 + cz * .7 + random() * .65;
    for (let blade = 0; blade < count; blade++) {
      const spread = random() * (bridge ? .025 : .15);
      const direction = random() * Math.PI * 2;
      const x = bridge && blade === 0 ? cx : cx + Math.cos(direction) * spread;
      const z = bridge && blade === 0 ? cz : cz + Math.sin(direction) * spread;
      const y = groundHeight(x, z) - .014;
      const length = height * (.6 + random() * .65);
      const width = (.014 + random() * .014) * (1 + front * .32 - back * .13);
      const lean = length * (.12 + random() * .3);
      const offset = positions.length / 3;
      for (let segment = 0; segment <= GRASS.segments; segment++) {
        const t = segment / GRASS.segments;
        const halfWidth = width * (1 - t) * ((.78 - .54 * fringe) + .85 * Math.sin(t * Math.PI));
        color.copy(rootColor).lerp(tipColor, .16 + .84 * t).lerp(haze, .16 * back)
          .multiplyScalar(1 - (.26 + .48 * contact) * (1 - t));
        for (const side of [-1, 1]) {
          positions.push(x + Math.cos(direction) * lean * t * t + Math.sin(direction) * halfWidth * side,
            y + length * t - lean * .18 * t * t,
            z + Math.sin(direction) * lean * t * t - Math.cos(direction) * halfWidth * side);
          colors.push(color.r, color.g, color.b);
          bends.push(t * t, phase, length / .4);
        }
        if (segment < GRASS.segments) {
          const a = offset + segment * 2;
          indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
    }
  }
  // Keep the planting density consistent as the footprint changes.
  const clumpCount = Math.round(Math.PI * GRASS.radiusX * GRASS.radiusZ * GRASS.clumpsPerArea);
  for (let clump = 0; clump < clumpCount; clump++) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * edge(angle);
    const x = Math.cos(angle) * radius * GRASS.radiusX;
    const z = meadowDepth(x, Math.sin(angle) * radius * GRASS.radiusZ);
    if (Math.hypot(x, z) < .24) continue;
    addClump(meadowX(x), z, radius);
  }
  // Inspect actual blade roots in front projection, not just random clump centers.
  // Keep the existing planting; compact bridge tufts connect detached edge islands.
  const roots: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < positions.length; i += (GRASS.segments + 1) * 6) {
    roots.push({ x: (positions[i]! + positions[i + 3]!) / 2,
      z: (positions[i + 2]! + positions[i + 5]!) / 2 });
  }
  roots.sort((a, b) => a.x - b.x);
  for (let i = 1; i < roots.length; i++) {
    const a = roots[i - 1]!, b = roots[i]!;
    if (Math.abs((a.x + b.x) / 2) < GRASS.radiusX * .65 || b.x - a.x <= .045) continue;
    const steps = Math.ceil((b.x - a.x) / .04);
    for (let step = 1; step < steps; step++) {
      const t = step / steps;
      const x = THREE.MathUtils.lerp(a.x, b.x, t);
      const z = THREE.MathUtils.lerp(a.z, b.z, t);
      addClump(x, z, Math.hypot(x / GRASS.radiusX, z / GRASS.radiusZ), true);
    }
  }
  // The right shoulder extends past the nominal radius. Stagger short tufts
  // along its curve after the original planting, so the rest keeps its seed.
  const rightEdge = roots[roots.length - 1]!.x;
  const start = meadowX(GRASS.radiusX * .88);
  for (let x = start; x < rightEdge - .02; x += .047) {
    const t = (x - start) / (rightEdge - start);
    const spread = THREE.MathUtils.lerp(.58, .085, t);
    const z = .22 + .12 * t + (random() * 2 - 1) * spread;
    const taper = THREE.MathUtils.smoothstep(t, .55, 1);
    addClump(x, z, .81 + .16 * taper, true, .82 - .24 * taper);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('grassBend', new THREE.Float32BufferAttribute(bends, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += .15;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide,
    roughness: .9, emissiveIntensity: .11 });
  const time = { value: 0 }, enabled = { value: 1 };
  material.onBeforeCompile = shader => {
    shader.uniforms.grassTime = time;
    shader.uniforms.grassMotion = enabled;
    shader.vertexShader = 'varying float bladeTip;\n' + grassWindHeader + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `
      #include <beginnormal_vertex>
      float slope = grassMotion * grassWave(grassBend.y) * 2.0 * sqrt(grassBend.x) / 0.4;
      objectNormal.y -= slope * (objectNormal.x + objectNormal.z * 0.22);
      objectNormal = normalize(objectNormal);
    `);
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      bladeTip = sqrt(grassBend.x);
      float bend = grassMotion * grassWave(grassBend.y) * grassBend.x * grassBend.z;
      transformed.x += bend;
      transformed.z += bend * 0.22;
    `);
    // A blade is a flat ribbon. Round the lighting towards the sky at the tip
    // after the double-sided normal flip, leaving the roots in contact shade.
    if (shader.fragmentShader) {
      shader.fragmentShader = 'varying float bladeTip;\n' + shader.fragmentShader.replace(
        '#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        vec3 up = viewMatrix[1].xyz;
        normal = normalize(normal + up * (0.2 + 0.65 * bladeTip));
      `);
    }
  };
  material.customProgramCacheKey = () => 'garden-grass-v2';
  const grass = new THREE.Mesh(geometry, material);
  grass.name = 'grass-blades';
  // Receiving the tree's shadow anchors the grass without a second grass shadow pass.
  grass.receiveShadow = true;
  group.add(grass);

  const soilPositions: number[] = [], soilColors: number[] = [], soilIndices: number[] = [];
  const rings = 40, sides = 160;
  const soilColor = new THREE.Color('#607d41');
  for (let ring = 0; ring <= rings; ring++) {
    const r = ring / rings;
    for (let side = 0; side <= sides; side++) {
      const angle = side / sides * Math.PI * 2;
      const baseX = Math.cos(angle) * r * edge(angle) * GRASS.radiusX;
      const x = meadowX(baseX);
      const z = meadowDepth(baseX, Math.sin(angle) * r * edge(angle) * GRASS.radiusZ);
      soilPositions.push(x, groundHeight(x, z) - .006, z);
      const moss = .92 + .12 * Math.sin(6 * x + z) * Math.cos(8 * z - x);
      const shade = moss * (.31 + .69 * THREE.MathUtils.smoothstep(Math.hypot(x, z), 0, 1.25));
      soilColors.push(soilColor.r * shade, soilColor.g * shade, soilColor.b * shade,
        .96 * (1 - THREE.MathUtils.smoothstep(r, .83, 1)));
      if (ring < rings && side < sides) {
        const a = ring * (sides + 1) + side, b = a + sides + 1;
        soilIndices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const soilGeometry = new THREE.BufferGeometry();
  soilGeometry.setAttribute('position', new THREE.Float32BufferAttribute(soilPositions, 3));
  soilGeometry.setAttribute('color', new THREE.Float32BufferAttribute(soilColors, 4));
  soilGeometry.setIndex(soilIndices);
  soilGeometry.computeVertexNormals();
  const soilMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true,
    depthWrite: false, roughness: 1, side: THREE.DoubleSide });
  const soil = new THREE.Mesh(soilGeometry, soilMaterial);
  soil.name = 'meadow-ground';
  soil.receiveShadow = true;
  group.add(soil);
  const clover = new THREE.Mesh(makeClover(), material);
  clover.name = 'meadow-clover';
  clover.receiveShadow = true;
  group.add(clover);
  function setDark(dark: boolean) {
    // Keep the baked tip gradients, but let the meadow recede under the tree.
    material.color.setHex(dark ? 0x96acdc : 0xf6f6f1);
    material.emissive.setHex(dark ? 0x263952 : 0x62795a);
    soilMaterial.color.setHex(dark ? 0x6f849f : 0xeaeee4);
  }
  setDark(false);
  return {
    group,
    setDark,
    update(seconds: number) { time.value = seconds; },
    setMotion(active: boolean) { enabled.value = active ? 1 : 0; },
    dispose() {
      group.removeFromParent();
      geometry.dispose(); clover.geometry.dispose(); material.dispose(); soilGeometry.dispose(); soilMaterial.dispose();
      group.clear();
    },
  };
}
