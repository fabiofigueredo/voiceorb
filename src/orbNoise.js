import {createNoise3D} from 'simplex-noise';

// Small seeded PRNG (mulberry32) so the noise field is reproducible across
// processes instead of depending on Math.random(). The seed value itself has
// no special meaning, it just has to stay constant.
const mulberry32 = (seed) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Shared by every orb style, so preview and video stay identical.
export const noise3D = createNoise3D(mulberry32(1029));

export const normalize = (v) => {
  const length = Math.hypot(v.x, v.y, v.z) || 1;
  return {x: v.x / length, y: v.y / length, z: v.z / length};
};

export const rotate = ({x, y, z}, yaw, pitch) => {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const x1 = x * cosYaw + z * sinYaw;
  const z1 = -x * sinYaw + z * cosYaw;
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  return {x: x1, y: y * cosPitch - z1 * sinPitch, z: y * sinPitch + z1 * cosPitch};
};
