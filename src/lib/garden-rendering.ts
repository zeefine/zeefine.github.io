/** Keep fine detail on small screens without oversampling a large Retina canvas. */
export function gardenResolution(width: number, height: number, deviceScale: number) {
  const pixelRatio = Math.min(deviceScale, 1.75, Math.sqrt(2_100_000 / (width * height)));
  // Match the projected tree, not the width of the empty space around it.
  const shadowSize = Math.min(width, height * 1.25) * pixelRatio <= 960 ? 1024 : 2048;
  return { pixelRatio, shadowSize, shadowRadius: 3.5 * shadowSize / 2048 };
}

/** Limit only ambient motion. Carry fractional time on 60/90/120/144 Hz displays. */
export function createGardenFrameGate() {
  const interval = 1000 / 30;
  let next = 0;
  return {
    reset() { next = 0; },
    due(now: number, interacting: boolean) {
      if (interacting) { next = 0; return true; }
      if (now + .5 < next) return false;
      next = (next && now - next < interval ? next : now) + interval;
      return true;
    },
  };
}
