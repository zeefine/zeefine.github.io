import * as THREE from 'three';

/** A single, sparse layer behind the foliage, denser just above the flowers. */
export function createGardenPollen() {
  const positions: number[] = [];
  const seeds: number[] = [];
  for (let i = 0; i < 42; i++) {
    const side = i % 2 ? 1 : -1;
    const lift = (i * .618034 + .23) % 1;
    const spread = (i * .414214 + .42) % 1;
    const depth = (i * .754878 + .13) % 1;
    positions.push(side * (1.18 + spread * (6.1 - lift)), .82 + 4.22 * lift ** 1.7, -1.5 - 2 * depth);
    seeds.push(((i * .323607) % 1) * Math.PI * 2, depth);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 2));
  const phase = { value: 0 };
  const pixelScale = { value: 1 };
  const shade = { value: new THREE.Color(0xe8b95b) };
  const night = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms: { phase, pixelScale, shade, night },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute vec2 seed;
      uniform float phase;
      uniform float pixelScale;
      uniform float night;
      varying float visibility;
      varying float softness;
      varying float glowing;
      void main() {
        float breeze = phase - position.x * .52 + seed.x;
        float drift = fract((phase + seed.x) / 6.2831853);
        vec3 p = position;
        p.x += (.24 + .12 * seed.y) * sin(breeze) + .06 * sin(2. * breeze);
        p.y += .82 * (drift - .5) + .09 * cos(breeze);
        // Disappear completely at both ends of the ascent before recycling.
        visibility = smoothstep(.0, .23, drift) * (1. - smoothstep(.65, 1., drift));
        softness = smoothstep(.68, .97, seed.y);
        // Only a few low points glow. Each follows the same seamless eight-second loop.
        glowing = night * step(position.y, 3.3) * step(.44, seed.y);
        if (night > 0.) {
          float pulse = .5 + .5 * sin(2. * phase + seed.x * 3. + seed.y * 5.);
          p.y -= .32 * glowing;
          visibility *= mix(.38, .54 + .46 * pulse, glowing);
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        gl_PointSize = pixelScale * mix(3.6 + 2.6 * seed.y + 8. * softness, 20. + 12. * seed.y, glowing);
      }
    `,
    fragmentShader: `
      uniform vec3 shade;
      varying float visibility;
      varying float softness;
      varying float glowing;
      void main() {
        float d = length(gl_PointCoord - .5) * 2.;
        float edge = 1. - smoothstep(.0, 1., d);
        vec3 tint = mix(shade, vec3(1., .985, .86), softness);
        gl_FragColor = vec4(tint, edge * visibility * mix(.82, .32, softness));
        if (glowing > 0.) {
          float core = 1. - smoothstep(.035, .18, d);
          float glow = .36 * edge * edge + .64 * core;
          vec3 amber = mix(vec3(1., .55, .09), vec3(1., .95, .58), core);
          gl_FragColor = vec4(amber, glow * visibility);
        }
        #include <colorspace_fragment>
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'garden-pollen';
  points.renderOrder = -1;
  return {
    points,
    update(seconds: number) { phase.value = (seconds % 8) * Math.PI / 4; },
    resize(width: number, pixelRatio: number) {
      pixelScale.value = pixelRatio * THREE.MathUtils.clamp(width / 1120, .65, 1.1);
    },
    setDark(dark: boolean) {
      shade.value.setHex(dark ? 0xffe6ab : 0xe8b95b);
      night.value = dark ? 1 : 0;
    },
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
