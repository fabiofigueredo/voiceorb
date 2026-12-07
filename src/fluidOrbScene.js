import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import {normalizePalette} from './orbPalettes.js';

// Light lavender backdrop of the fluid style (preview stage and video).
export const FLUID_BACKGROUND = '#e8f0fc';

// Ashima Arts / Stefan Gustavson 3D simplex noise (MIT), the usual GLSL port.
const SIMPLEX_NOISE = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0)) +
    i.y + vec4(0.0, i1.y, i2.y, 1.0)) +
    i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
`;

// Radial displacement of the unit sphere: flowing ribbed bands (warped by
// noise and only present on part of the surface) on top of soft lumps.
// The audio uniforms deepen the bands, roughen the body and swell the size.
const DISPLACEMENT = /* glsl */ `
uniform float uTime;
uniform float uEnergy;
uniform float uBass;
uniform float uMids;
uniform float uHighs;
varying float vGroove;

const vec3 RIB_AXIS = vec3(0.3487, 0.8967, 0.2491);

float orbRadius(vec3 p, out float groove) {
#ifdef WATER
  // Water: shallow, faster ripples over bigger, wobblier swells.
  float ribAmplitude = 0.012 + (uBass * 0.6 + uEnergy * 0.4) * 0.03;
  float lumpAmplitude = 0.06 + uMids * 0.08 + uEnergy * 0.05;
  float ribFrequency = 8.0 + uHighs * 5.0;
  float speed = 1.9;
#else
  float ribAmplitude = 0.04 + (uBass * 0.6 + uEnergy * 0.4) * 0.06;
  float lumpAmplitude = 0.04 + uMids * 0.06 + uEnergy * 0.03;
  float ribFrequency = 12.0 + uHighs * 4.0;
  float speed = 1.0;
#endif
  float t = uTime * speed;
  float warp = snoise(p * 0.9 + vec3(0.0, 0.0, t * 0.15));
  float ribs = sin(dot(p, RIB_AXIS) * ribFrequency + warp * 1.8 - t * 1.4);
  float envelope = clamp(0.3 + 0.9 * snoise(p * 0.8 + vec3(7.1, -3.3, t * 0.12)), 0.0, 1.0);
  float lump = snoise(p * 0.9 + vec3(-5.0, 2.0, t * 0.3));
  groove = pow((1.0 - ribs) * 0.5, 2.0) * envelope;
  return 1.0 + uEnergy * 0.1 + ribAmplitude * ribs * envelope + lumpAmplitude * lump;
}
`;

// Displaces each vertex and recomputes its normal from two nearby displaced
// points, so lighting follows the deformed surface exactly.
const DISPLACED_NORMAL = /* glsl */ `
  float groove;
  vec3 basePosition = normalize(position);
  vec3 displacedPosition = basePosition * orbRadius(basePosition, groove);
  vGroove = groove;

  vec3 helper = abs(basePosition.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tangentA = normalize(cross(basePosition, helper));
  vec3 tangentB = normalize(cross(basePosition, tangentA));
  float unused;
  vec3 neighbourA = normalize(basePosition + tangentA * 0.012);
  vec3 neighbourB = normalize(basePosition + tangentB * 0.012);
  neighbourA *= orbRadius(neighbourA, unused);
  neighbourB *= orbRadius(neighbourB, unused);
  vec3 objectNormal = normalize(cross(neighbourA - displacedPosition, neighbourB - displacedPosition));
  if (dot(objectNormal, basePosition) < 0.0) objectNormal = -objectNormal;
`;

// Water: a custom transparent shader. Reflection and refraction both sample
// an analytic "studio" painted with the palette (so the water reflects the
// chosen colors), Fresnel makes the rim reflective and the centre clear,
// and softbox highlights give the wet look. The inner (back) surface is
// drawn first, fainter, to give the volume depth.
const WATER_VERTEX = /* glsl */ `
${SIMPLEX_NOISE}
${DISPLACEMENT}
varying vec3 vViewNormal;
varying vec3 vViewPosition;
void main() {
  ${DISPLACED_NORMAL}
  vec4 mvPosition = modelViewMatrix * vec4(displacedPosition, 1.0);
  vViewPosition = mvPosition.xyz;
  vViewNormal = normalize(normalMatrix * objectNormal);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const WATER_FRAGMENT = /* glsl */ `
uniform vec3 uLight;
uniform vec3 uBase;
uniform vec3 uDeep;
uniform float uEnergy;
uniform float uBackFace;
varying vec3 vViewNormal;
varying vec3 vViewPosition;
varying float vGroove;

const vec3 KEY_DIRECTION = vec3(-0.5145, 0.6080, 0.5145);
const vec3 FILL_DIRECTION = vec3(0.7552, 0.1079, 0.6473);

vec3 studio(vec3 direction) {
  float up = direction.y * 0.5 + 0.5;
  // Dark, saturated "floor" below the horizon, bright tinted sky above:
  // the contrast is what makes a clear volume read as liquid.
  vec3 floorColor = mix(uDeep * 0.45, uBase, smoothstep(0.0, 0.5, up));
  vec3 skyColor = mix(uBase, uLight * 1.15, smoothstep(0.5, 1.0, up));
  vec3 color = up < 0.5 ? floorColor : skyColor;
  float key = pow(max(dot(direction, KEY_DIRECTION), 0.0), 90.0);
  float window = pow(max(dot(direction, vec3(-0.2873, 0.8618, 0.4176)), 0.0), 22.0);
  float fill = pow(max(dot(direction, FILL_DIRECTION), 0.0), 16.0);
  return color + vec3(key * 3.0 + window * 0.6) + uLight * fill * 0.8;
}

void main() {
  vec3 normal = normalize(vViewNormal);
  if (uBackFace > 0.5) normal = -normal;
  vec3 view = normalize(-vViewPosition);
  float facing = clamp(dot(normal, view), 0.0, 1.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 3.0);

  vec3 reflection = studio(reflect(-view, normal));
  vec3 refraction = studio(refract(-view, normal, 1.0 / 1.33)) * mix(vec3(1.0), uBase, 0.6);
  float specular = pow(max(dot(normal, normalize(KEY_DIRECTION + view)), 0.0), 140.0) * 1.8;

  vec3 color = mix(refraction, reflection, fresnel) + specular;
  color = mix(color, uDeep, vGroove * 0.12);
  float alpha = clamp(0.07 + fresnel * 0.92 + specular + uEnergy * 0.05, 0.0, 1.0);
  if (uBackFace < 0.5) {
    // Thick-lens band between the clear centre and the bright rim, where
    // light bends the most: deeper, saturated color, like a water drop.
    float rim = 1.0 - facing;
    float lens = smoothstep(0.2, 0.55, rim) * (1.0 - smoothstep(0.72, 0.96, rim));
    color = mix(color, mix(uBase, uDeep, 0.45), lens * 0.6);
    alpha = max(alpha, lens * 0.62);
  } else {
    // Light focused through the drop pools on the far inner wall (caustic).
    float caustic = pow(max(dot(normal, -KEY_DIRECTION), 0.0), 6.0);
    color += uLight * caustic * 0.9;
    alpha = alpha * 0.5 + caustic * 0.35;
  }
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <premultiplied_alpha_fragment>
}
`;

// Picks the material colors out of a 2–4 color palette (highlight → shadow).
const paletteRoles = (palette) => {
  const colors = normalizePalette(palette);
  const last = colors.length - 1;
  return {
    light: colors[0],
    // Lighting brightens the body, so the base sits on the darker side.
    base: colors[Math.min(last, Math.round(last * 0.75))],
    mid: colors[Math.min(last, 1)],
    deep: colors[last],
  };
};

/**
 * Real-time three.js scene of the fluid orb. Used live for the preview and,
 * frame by frame at the final resolution, for the video export, so both
 * always look the same.
 *
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas
 * @param {number} options.width CSS pixels.
 * @param {number} options.height CSS pixels.
 * @param {number} [options.pixelRatio]
 * @param {string|null} [options.background] Opaque backdrop, or transparent.
 * @param {number} [options.fill] Orb diameter as a fraction of the frame's
 *   shorter side.
 * @param {boolean} [options.preserveDrawingBuffer] Needed to read frames back.
 * @param {'fluid'|'water'} [options.variant] Matte clay or transparent water.
 */
export function createFluidOrbScene({
  canvas,
  width,
  height,
  pixelRatio = 1,
  background = null,
  fill = 0.5,
  preserveDrawingBuffer = false,
  variant = 'fluid',
}) {
  const isWater = variant === 'water';
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: !background, preserveDrawingBuffer});
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  if (background) renderer.setClearColor(background, 1);
  else renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 50);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.6);
  keyLight.position.set(-3, 4, 5);
  const hemisphere = new THREE.HemisphereLight(0xffffff, 0x000000, 0.35);
  scene.add(keyLight, hemisphere);

  const uniforms = {
    uTime: {value: 0},
    uEnergy: {value: 0},
    uBass: {value: 0},
    uMids: {value: 0},
    uHighs: {value: 0},
    uDeep: {value: new THREE.Color()},
    uLight: {value: new THREE.Color()},
    uBase: {value: new THREE.Color()},
  };

  const material = new THREE.MeshPhysicalMaterial({
    roughness: 0.48,
    metalness: 0,
    clearcoat: 0.18,
    clearcoatRoughness: 0.55,
    sheen: 0.45,
    sheenRoughness: 0.6,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SIMPLEX_NOISE}\n${DISPLACEMENT}`)
      .replace('#include <beginnormal_vertex>', DISPLACED_NORMAL)
      .replace('#include <begin_vertex>', 'vec3 transformed = displacedPosition;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGroove;\nuniform vec3 uDeep;')
      // The band valleys take the palette's deepest color.
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uDeep, clamp(vGroove * 0.75, 0.0, 1.0));',
      );
  };

  const waterMaterial = (side, backFace) =>
    new THREE.ShaderMaterial({
      defines: {WATER: ''},
      uniforms: {...uniforms, uBackFace: {value: backFace ? 1 : 0}},
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      side,
      transparent: true,
      depthWrite: false,
      // The WebGL canvas is premultiplied; without this a transparent
      // preview canvas shows the water milky white.
      premultipliedAlpha: true,
    });

  const geometry = new THREE.SphereGeometry(1, 320, 220);
  const orb = new THREE.Group();
  const materials = [];
  if (isWater) {
    const inner = new THREE.Mesh(geometry, waterMaterial(THREE.BackSide, true));
    const outer = new THREE.Mesh(geometry, waterMaterial(THREE.FrontSide, false));
    inner.renderOrder = 0;
    outer.renderOrder = 1;
    orb.add(inner, outer);
    materials.push(inner.material, outer.material);
  } else {
    orb.add(new THREE.Mesh(geometry, material));
    materials.push(material);
  }
  scene.add(orb);

  const frame = (nextWidth, nextHeight) => {
    const aspect = nextWidth / nextHeight;
    camera.aspect = aspect;
    // Distance at which the orb (≈ radius 1) spans `fill` of the shorter side.
    const visibleShort = 2 / fill;
    const visibleHeight = aspect >= 1 ? visibleShort : visibleShort / aspect;
    camera.position.set(0, 0, visibleHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  frame(width, height);

  return {
    setPalette(palette) {
      const {light, base, mid, deep} = paletteRoles(palette);
      uniforms.uLight.value.set(light);
      uniforms.uBase.value.set(isWater ? mid : base);
      material.color.set(base);
      material.sheenColor.set(light);
      uniforms.uDeep.value.set(deep);
      hemisphere.color.set(light);
      hemisphere.groundColor.set(deep);
    },
    update({time = 0, energy = 0, bass = 0, mids = 0, highs = 0}) {
      uniforms.uTime.value = time;
      uniforms.uEnergy.value = energy;
      uniforms.uBass.value = bass;
      uniforms.uMids.value = mids;
      uniforms.uHighs.value = highs;
      // Slow tumble, like the reference.
      orb.rotation.set(Math.sin(time * 0.21) * 0.55, time * 0.32, 0);
    },
    render() {
      renderer.render(scene, camera);
    },
    resize(nextWidth, nextHeight) {
      renderer.setSize(nextWidth, nextHeight, false);
      frame(nextWidth, nextHeight);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      for (const used of materials) used.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
