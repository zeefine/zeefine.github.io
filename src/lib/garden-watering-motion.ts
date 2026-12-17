/** One finite shower, independent of the looping breeze and saved watering count. */
export const WATERING_SECONDS = 2.6;
export const WATER_IMPACT_COUNT = 12;
export const WATER_RESPONSE_SECONDS = .9;
export const WATER_ECHO_DELAY = .22;
export const SPLASH_SECONDS = .34;
/** Local blade response only; independent of all ambient wind strengths. */
export const WATER_LEAF_RESPONSE = { strength: .36, damping: 2.8, frequency: 2.4, echo: .32 } as const;
export type WaterPoint = readonly [number, number, number];
export type WaterDrop = {
  target: WaterPoint; startY: number; drift: number; radius: number; delay: number; duration: number;
};

/** Pick exposed leaves, then spread the shower across the actual stage's canopy. */
export function wateringTargets(points: readonly WaterPoint[]): WaterPoint[] {
  const cells = new Map<string, WaterPoint>();
  for (const point of points) {
    const key = `${Math.floor(point[0] / .65)},${Math.floor(point[2] / .65)}`;
    const previous = cells.get(key);
    if (!previous || point[1] > previous[1]) cells.set(key, point);
  }
  const candidates = [...cells.values()].sort((a, b) => b[1] - a[1]);
  if (!candidates.length) return [];
  const chosen = [candidates.shift()!];
  while (chosen.length < WATER_IMPACT_COUNT && candidates.length) {
    let best = 0, distance = -1;
    candidates.forEach((point, index) => {
      const nearest = Math.min(...chosen.map(other => (point[0] - other[0]) ** 2 + (point[2] - other[2]) ** 2));
      if (nearest > distance) { distance = nearest; best = index; }
    });
    chosen.push(candidates.splice(best, 1)[0]!);
  }
  return chosen;
}

export function wateringDrops(targets: readonly WaterPoint[]): WaterDrop[] {
  const crown = Math.max(...targets.map(point => point[1]));
  return targets.flatMap((target, index) => {
    // Let the smaller bead follow the first along a slightly different arc.
    const phase = index * 2.4;
    const height = crown + .96 + .24 * Math.sin(phase);
    const duration = .49 + .21 * Math.sqrt(height - target[1]);
    const delay = index * .026 + .042 * Math.abs(Math.sin(phase));
    return [0, 1].map(pass => ({
      target, duration, delay: delay + pass * WATER_ECHO_DELAY,
      startY: height - pass * .14,
      drift: .16 * Math.sin(phase + .6) + (pass ? -.12 : .12),
      radius: (pass ? .038 : .054) * (1 + .12 * Math.cos(phase)),
    }));
  });
}

/** Accelerate and stretch in flight, then flatten against the blade. */
export function sampleWaterDrop(drop: WaterDrop, seconds: number) {
  const age = seconds - drop.delay;
  const fraction = Math.max(0, Math.min(1, age / drop.duration));
  const contact = Math.max(0, Math.min(1, (age - drop.duration) / .09));
  return {
    x: drop.target[0] + drop.drift * (1 - fraction) ** 2,
    y: drop.startY + (drop.target[1] - drop.startY) * (.2 * fraction + .8 * fraction * fraction),
    scale: Math.max(0, Math.min(1, age / .11, 1 - contact)),
    stretch: (1.12 + 1.13 * fraction) * (1 - .72 * contact),
  };
}

/** A short ballistic fan at the first impact, in the local frame of the leaf. */
export function sampleSplash(drop: WaterDrop, seconds: number, side: number) {
  const age = seconds - (drop.delay + drop.duration);
  if (age < 0 || age >= SPLASH_SECONDS) return null;
  const t = age / SPLASH_SECONDS;
  const height = .12 + .055 * side + drop.drift * .1;
  return {
    x: drop.target[0] + (side * .32 + drop.drift * .3) * t,
    y: drop.target[1] + 4 * height * t * (1 - t) - .09 * t,
    z: drop.target[2] + t * .18,
    radius: drop.radius * .56 * Math.min(1, t * 8) * (1 - t * t),
  };
}

export function createWateringClock() {
  let seconds = -1;
  let lastImpact = 0;
  return {
    get seconds() { return seconds; },
    get active() { return seconds >= 0; },
    // Only the falling drops lock the button. Splashes and leaf recoil can finish later.
    get falling() { return seconds >= 0 && seconds < lastImpact; },
    start(impactSeconds: number) { lastImpact = impactSeconds; seconds = 0; },
    stop() { seconds = -1; },
    advance(delta: number) {
      if (seconds < 0 || !Number.isFinite(delta) || delta <= 0) return;
      seconds += delta;
      if (seconds >= WATERING_SECONDS) seconds = -1;
    },
  };
}
