import FFT from 'fft.js';
import {clamp} from '../src/orbMath.js';

const percentile = (values, ratio) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * ratio))];
};

const normalizeSeries = (values, floorRatio = 0.12, ceilingRatio = 0.95) => {
  const floor = percentile(values, floorRatio);
  const ceiling = percentile(values, ceilingRatio);
  const span = Math.max(ceiling - floor, 1e-8);
  return values.map((value) => clamp((value - floor) / span));
};

const smoothSeries = (values, attack = 0.42, release = 0.13) => {
  let previous = 0;
  return values.map((value) => {
    const factor = value > previous ? attack : release;
    previous += (value - previous) * factor;
    return previous;
  });
};

export function analyzeAudioFrames(samples, sampleRate = 16000, fps = 30) {
  const fftSize = 1024;
  const fft = new FFT(fftSize);
  const input = new Array(fftSize).fill(0);
  const output = fft.createComplexArray();
  const samplesPerFrame = sampleRate / fps;
  const totalFrames = Math.max(1, Math.ceil(samples.length / samplesPerFrame));
  const raw = {energy: [], bass: [], mids: [], highs: []};

  for (let frame = 0; frame < totalFrames; frame += 1) {
    const center = Math.floor(frame * samplesPerFrame);
    const start = center - Math.floor(fftSize / 2);
    let squareSum = 0;

    for (let index = 0; index < fftSize; index += 1) {
      const sampleIndex = start + index;
      const sample = sampleIndex >= 0 && sampleIndex < samples.length ? samples[sampleIndex] : 0;
      const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (fftSize - 1));
      input[index] = sample * window;
      squareSum += sample * sample;
    }

    fft.realTransform(output, input);
    const bandPower = {bass: 0, mids: 0, highs: 0};
    const bandCount = {bass: 0, mids: 0, highs: 0};

    for (let bin = 1; bin < fftSize / 2; bin += 1) {
      const frequency = (bin * sampleRate) / fftSize;
      const real = output[bin * 2];
      const imaginary = output[bin * 2 + 1];
      const power = real * real + imaginary * imaginary;
      let band;
      if (frequency >= 70 && frequency < 280) band = 'bass';
      else if (frequency >= 280 && frequency < 3200) band = 'mids';
      else if (frequency >= 3200 && frequency < Math.min(7800, sampleRate / 2)) band = 'highs';
      if (band) {
        bandPower[band] += power;
        bandCount[band] += 1;
      }
    }

    raw.energy.push(Math.sqrt(squareSum / fftSize));
    for (const band of ['bass', 'mids', 'highs']) {
      raw[band].push(Math.sqrt(bandPower[band] / Math.max(1, bandCount[band])));
    }
  }

  const normalized = {
    energy: smoothSeries(normalizeSeries(raw.energy, 0.16, 0.96), 0.5, 0.12),
    bass: smoothSeries(normalizeSeries(raw.bass, 0.12, 0.95), 0.36, 0.12),
    mids: smoothSeries(normalizeSeries(raw.mids, 0.12, 0.95), 0.4, 0.13),
    highs: smoothSeries(normalizeSeries(raw.highs, 0.16, 0.96), 0.32, 0.11),
  };

  return Array.from({length: totalFrames}, (_, index) => ({
    energy: normalized.energy[index] < 0.035 ? 0 : normalized.energy[index],
    bass: normalized.bass[index],
    mids: normalized.mids[index],
    highs: normalized.highs[index],
  }));
}
