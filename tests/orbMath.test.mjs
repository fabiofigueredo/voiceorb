import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeAudioFrames} from '../server/audioAnalysis.mjs';
import {extractBrowserBands} from '../src/orbMath.js';

test('detects browser frequency energy', () => {
  const data = new Uint8Array(1024);
  data.fill(180, 3, 150);
  const result = extractBrowserBands(data, 48000);
  assert.ok(result.energy > 0);
  assert.ok(result.bass > 0);
});

test('analyzes one signal value for every video frame', () => {
  const sampleRate = 16000;
  const samples = Float32Array.from(
    {length: sampleRate},
    (_, index) => Math.sin((2 * Math.PI * 220 * index) / sampleRate) * (index / sampleRate),
  );
  const frames = analyzeAudioFrames(samples, sampleRate, 30);
  assert.equal(frames.length, 30);
  assert.ok(frames.some((frame) => frame.energy > 0.5));
  for (const frame of frames) {
    for (const value of Object.values(frame)) assert.ok(value >= 0 && value <= 1);
  }
});
