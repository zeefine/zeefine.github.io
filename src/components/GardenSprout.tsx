import watercolor from '../assets/garden-sprout.webp';

// Coordinates in the original painting. Keep the stem, flowers and paper still
// while each leaf pivots at the fork. The caption below the crop is live text.
const parts = {
  left: 'M805 410 Q747 437 675 409 T561 310 Q581 269 686 277 T805 380 Z',
  right: 'M810 402 L829 349 Q890 255 1019 312 Q960 446 810 402 Z',
  petal: 'M1018 468 Q1040 411 1108 424 Q1100 493 1018 468 Z',
};

// Leave a little paper under each moving edge so the washes overlap seamlessly.
const cutouts = [
  'M805 410 Q700 435 647 380 L588 321 Q715 235 804 393 Z',
  'M810 402 Q862 284 991 327 Q920 436 810 402 Z',
  'M1030 469 Q1044 434 1091 436 Q1078 480 1030 469 Z',
];

/** Rendered with the initial HTML, before the WebGL module or React hydration. */
export default function GardenSprout() {
  return (
    <svg className="garden-sprout" viewBox="328 98 1000 500" width="400" height="200" aria-hidden="true">
      <defs>
        <pattern id="sprout-paint" patternUnits="userSpaceOnUse" width="1656" height="950">
          <image href={watercolor.src} width="1656" height="950" />
        </pattern>
      </defs>
      <g fill="url(#sprout-paint)">
        <path fillRule="evenodd" d={`M328 98 H1328 V598 H328 Z ${cutouts.join(' ')}`} />
        {Object.entries(parts).map(([name, path]) => (
          <path key={name} className={`sprout-${name}`} d={path} />
        ))}
      </g>
    </svg>
  );
}
