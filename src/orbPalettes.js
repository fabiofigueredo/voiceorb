// Orb color palettes, ordered from the lit highlight to the shadow side.
// Shared by the browser preview and the server-side video export.
export const ORB_PALETTES = {
  cobalto: {label: 'Cobalto', colors: ['#b4c6ff', '#5573ff', '#2236ee', '#1b15a6']},
  oceano: {label: 'Oceano', colors: ['#b7f7ff', '#5dd8f5', '#5076ee', '#8b5cf6']},
  aurora: {label: 'Aurora', colors: ['#dcffec', '#5ef2b0', '#22b5a5', '#3b5bdb']},
  solar: {label: 'Solar', colors: ['#fff4d6', '#ffc15e', '#ff7a3d', '#d6336c']},
  neon: {label: 'Neon', colors: ['#ffe3f6', '#ff7ad9', '#c04cf0', '#5b3df5']},
  lunar: {label: 'Lunar', colors: ['#ffffff', '#cfd8e6', '#8a9bb5', '#4b5870']},
};

export const DEFAULT_PALETTE = ORB_PALETTES.cobalto.colors;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

// Accepts an array or a comma-separated string of 2–4 "#rrggbb" colors.
// Anything else falls back to the default palette, so untrusted input
// (e.g. a form field sent to the server) can never break rendering.
export const normalizePalette = (value) => {
  const colors = Array.isArray(value) ? value : String(value ?? '').split(',');
  const cleaned = colors.map((color) => String(color).trim().toLowerCase());
  if (cleaned.length < 2 || cleaned.length > 4 || !cleaned.every((color) => HEX_COLOR.test(color))) {
    return DEFAULT_PALETTE;
  }
  return cleaned;
};

export const hexToRgb = (hex) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));

// Returns t (0 = highlight … 1 = shadow) → [r, g, b], interpolating the
// palette as evenly spaced gradient stops. Cached: it's hit every frame.
const samplerCache = new Map();
export const paletteSampler = (palette) => {
  const key = palette.join(',');
  if (!samplerCache.has(key)) {
    const stops = palette.map((hex, index) => ({stop: index / (palette.length - 1), color: hexToRgb(hex)}));
    samplerCache.set(key, (t) => {
      const value = Math.min(1, Math.max(0, t));
      for (let index = 1; index < stops.length; index += 1) {
        const previous = stops[index - 1];
        const current = stops[index];
        if (value <= current.stop) {
          const localT = (value - previous.stop) / (current.stop - previous.stop || 1);
          return previous.color.map((channel, i) => Math.round(channel + (current.color[i] - channel) * localT));
        }
      }
      return stops[stops.length - 1].color;
    });
  }
  return samplerCache.get(key);
};
