import {clamp} from './orbMath.js';
import {noise3D, normalize, rotate} from './orbNoise.js';
import {normalizePalette, paletteSampler} from './orbPalettes.js';

// Direction the old gradient's highlight (cx 32%, cy 24%) simulated: up,
// left, and slightly toward the viewer.
const LIGHT_DIRECTION = normalize({x: -0.55, y: -0.62, z: 0.56});

// Cheap deterministic pseudo-random value in [0, 1) for a given integer seed.
const hash = (seed) => {
  const s = Math.sin(seed * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

// Distributes `count` points evenly across a unit sphere, then nudges each
// one by a small fixed amount so the lattice's spiral pattern (very visible
// once particles are lit up) reads as organic scatter instead of a grid.
// Also carries a per-particle random size/brightness multiplier for the same
// reason. Cached per count so repeated calls (one per rendered frame) only
// redo the rotation/noise work.
const fibonacciSphere = (count) => {
  const points = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const jitter = 0.045;
  for (let index = 0; index < count; index += 1) {
    const y = 1 - (index / Math.max(1, count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * index;
    const point = normalize({
      x: Math.cos(theta) * radiusAtY + (hash(index * 12.9898) - 0.5) * jitter,
      y: y + (hash(index * 78.233 + 1) - 0.5) * jitter,
      z: Math.sin(theta) * radiusAtY + (hash(index * 37.719 + 2) - 0.5) * jitter,
    });
    points.push({...point, variance: 0.65 + hash(index * 91.345 + 3) * 0.7});
  }
  return points;
};

const sphereCache = new Map();
const spherePoints = (count) => {
  if (!sphereCache.has(count)) sphereCache.set(count, fibonacciSphere(count));
  return sphereCache.get(count);
};

// Fixed anchor directions (in the sphere's own space, so they turn with it)
// where sharp spikes can grow out of the surface when the audio hits.
const SPIKE_COUNT = 12;
const SPIKE_DIRECTIONS = fibonacciSphere(SPIKE_COUNT).map((point, index) =>
  normalize({
    x: point.x + (hash(index * 5.17 + 11) - 0.5) * 0.5,
    y: point.y + (hash(index * 9.31 + 13) - 0.5) * 0.5,
    z: point.z + (hash(index * 3.77 + 17) - 0.5) * 0.5,
  }),
);
// Angular half-width of a spike's base, in radians. Displacement falls off
// linearly with the angle from the spike axis, which gives a true cone with
// a pointed tip (a power/gaussian falloff would round the tip off).
const SPIKE_WIDTH = 0.36;
const SPIKE_MIN_ALIGNMENT = Math.cos(SPIKE_WIDTH);

/**
 * Deterministic particle field for one frame: a slowly rotating sphere whose
 * surface is textured by 3D simplex noise (the "veins") and rim-lit at the
 * silhouette, same idea as the reference point-cloud renders. Pure function
 * of (time, signals, count) so it produces identical output in the browser
 * preview and the server-side video export.
 */
export const createOrbParticles = ({
  time = 0,
  energy = 0,
  bass = 0,
  mids = 0,
  highs = 0,
  size = 420,
  count = 1800,
  palette,
}) => {
  const sampleColor = paletteSampler(normalizePalette(palette));
  const e = clamp(energy);
  const b = clamp(bass);
  const m = clamp(mids);
  const h = clamp(highs);
  const center = size / 2;
  // Energy "breathes" the whole sphere: up to ~22% bigger at full volume.
  const baseRadius = size * (0.275 + e * 0.06);
  const yaw = time * 0.16;
  const pitch = Math.sin(time * 0.09) * 0.22;
  const noiseSpeed = 0.12 + h * 0.36;
  const noiseFrequency = 1.5 + b * 1.1;
  const veinWidth = 0.32 + m * 0.24;
  const fineFrequency = noiseFrequency * 3.1;

  // How hard the spikes are pushed right now. Each spike gets its own
  // noise-driven level (squared, so most stay down and a few shoot out),
  // which makes different spikes fire at different moments instead of the
  // whole sphere swelling evenly.
  const spikeDrive = clamp(e * 0.45 + b * 0.4 + m * 0.3 + h * 0.15);
  const spikeLevels = SPIKE_DIRECTIONS.map(
    (_, index) => clamp(0.5 + 0.75 * noise3D(index * 17.3, time * 1.4, 3.9)) ** 2 * spikeDrive * 0.44,
  );

  const particles = spherePoints(count).map((point) => {
    const rotated = rotate(point, yaw, pitch);

    // Sharp spikes: pointed cones instead of the smooth bulges a sine
    // wobble makes.
    let spike = 0;
    for (let index = 0; index < SPIKE_COUNT; index += 1) {
      const level = spikeLevels[index];
      if (level < 0.002) continue;
      const direction = SPIKE_DIRECTIONS[index];
      const alignment = point.x * direction.x + point.y * direction.y + point.z * direction.z;
      if (alignment > SPIKE_MIN_ALIGNMENT) {
        const angle = Math.acos(Math.min(1, alignment));
        spike += level * (1 - angle / SPIKE_WIDTH) ** 1.6;
      }
    }

    // Highs make the surface "crackle": many tiny, short-lived needles.
    const crackleNoise = noise3D(point.x * 9 + 3.1, point.y * 9 - 8.4, point.z * 9 + time * 2.6);
    const crackle = h * 0.07 * clamp(crackleNoise) ** 3;

    // A very small low-frequency wobble only keeps the base surface alive.
    const wobble = 1 + Math.sin(rotated.x * 2.4 + time * 0.7) * b * 0.02 + spike + crackle;
    const radius = baseRadius * wobble;
    const tip = clamp((spike + crackle) * 4);

    // Sampling 3D noise on the rotated surface produces flowing threads; a
    // ridge around zero reads as a bright vein against a dimmer base.
    const n = noise3D(
      rotated.x * noiseFrequency,
      rotated.y * noiseFrequency,
      rotated.z * noiseFrequency + time * noiseSpeed,
    );
    const veinBrightness = clamp(1 - Math.abs(n) / veinWidth) ** 1.4;

    // A finer, faster noise layer gives the whole surface a grainy "dust"
    // texture so it isn't empty between veins, like the reference renders.
    const grain = clamp(
      0.35 +
        0.65 *
          noise3D(
            rotated.x * fineFrequency + 41.7,
            rotated.y * fineFrequency + 7.3,
            rotated.z * fineFrequency + time * noiseSpeed * 1.6,
          ),
    );

    // Points seen edge-on (small |z|) sit on the visual rim and read
    // brighter, matching the limb-brightening in the reference images.
    const rim = clamp(1 - Math.abs(rotated.z)) ** 2.2;

    const lightDot = clamp(
      (rotated.x * LIGHT_DIRECTION.x + rotated.y * LIGHT_DIRECTION.y + rotated.z * LIGHT_DIRECTION.z + 1) / 2,
    );
    const depth = clamp((rotated.z + 1) / 2);
    const [red, green, blue] = sampleColor(1 - lightDot);
    const dust = 0.1 + grain * 0.16 + rim * 0.14;
    const brightness = clamp(dust + veinBrightness * 0.78 + e * 0.3 + tip * 0.45);

    return {
      x: center + rotated.x * radius,
      y: center + rotated.y * radius,
      z: rotated.z,
      radius:
        (0.5 + grain * 0.45 + veinBrightness * 0.9 + rim * 0.55 + e * 0.6) *
        point.variance *
        (size / 420) *
        (0.55 + depth * 0.6),
      opacity: clamp(brightness * point.variance * (0.45 + depth * 0.65)),
      color: `rgb(${red}, ${green}, ${blue})`,
    };
  });

  // Back-to-front so nearer particles overlap farther ones correctly.
  return particles.sort((a, b2) => a.z - b2.z);
};
