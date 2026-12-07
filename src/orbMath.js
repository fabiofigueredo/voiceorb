export const clamp = (value, minimum = 0, maximum = 1) =>
  Math.min(maximum, Math.max(minimum, value));

export const average = (values) => {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

export const extractBrowserBands = (frequencyData, sampleRate) => {
  const nyquist = sampleRate / 2;
  const indexFor = (frequency) =>
    Math.min(
      frequencyData.length - 1,
      Math.max(0, Math.floor((frequency / nyquist) * frequencyData.length)),
    );
  const band = (from, to) => {
    const start = indexFor(from);
    const end = Math.max(start + 1, indexFor(to));
    return average(Array.from(frequencyData.slice(start, end))) / 255;
  };

  const bass = band(70, 280);
  const mids = band(280, 3200);
  const highs = band(3200, 9000);
  const rawEnergy = bass * 0.46 + mids * 0.39 + highs * 0.15;
  const energy = clamp((rawEnergy - 0.025) * 3.8);

  return {
    energy,
    bass: clamp(bass * 2.3),
    mids: clamp(mids * 2.15),
    highs: clamp(highs * 2.6),
  };
};
