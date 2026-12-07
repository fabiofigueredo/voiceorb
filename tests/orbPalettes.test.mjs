import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_PALETTE, normalizePalette} from '../src/orbPalettes.js';

test('accepts 2 to 4 hex colors as an array or comma-separated string', () => {
  assert.deepEqual(normalizePalette('#FF0000, #00ff00,#0000ff'), ['#ff0000', '#00ff00', '#0000ff']);
  assert.deepEqual(normalizePalette(['#111111', '#222222']), ['#111111', '#222222']);
});

test('falls back to the default palette on invalid input', () => {
  for (const value of [undefined, '', '#fff,#000', 'red,blue', ['#111111'], '#1,#2,#3,#4,#5', '#111111,#222222,"><script>']) {
    assert.deepEqual(normalizePalette(value), DEFAULT_PALETTE);
  }
});
