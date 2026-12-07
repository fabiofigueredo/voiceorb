import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import sharp from 'sharp';
import {analyzeAudioFrames} from './audioAnalysis.mjs';
import {createOrbParticles} from '../src/orbParticles.js';
import {normalizePalette} from '../src/orbPalettes.js';

const ffmpegPath = ffmpegInstaller.path;

export const FORMATS = {
  square: {width: 1080, height: 1080},
  vertical: {width: 1080, height: 1920},
  horizontal: {width: 1920, height: 1080},
};

// Particle count for the exported video. Higher looks denser (closer to the
// reference renders) but each extra particle adds an SVG circle that sharp
// has to rasterize on every one of the video's frames, so it trades directly
// against render time.
const VIDEO_PARTICLE_COUNT = 2600;

export const ORB_STYLES = ['fluid', 'water', 'particles'];
export const VIDEO_FPS = 30;

const run = (command, args, {collectStdout = false} = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {stdio: ['ignore', 'pipe', 'pipe']});
    const stdout = [];
    const stderr = [];
    child.stdout.on('data', (chunk) => collectStdout && stdout.push(chunk));
    child.stderr.on('data', (chunk) => stderr.push(chunk));
    child.on('error', (error) => {
      if (error.code === 'ENOENT') {
        reject(new Error('O FFmpeg incluído no projeto não foi encontrado. Execute npm install novamente.'));
        return;
      }
      reject(error);
    });
    child.on('close', (code) => {
      if (code === 0) {
        resolve(collectStdout ? Buffer.concat(stdout) : undefined);
        return;
      }
      reject(new Error(Buffer.concat(stderr).toString('utf8').trim() || `${command} terminou com código ${code}.`));
    });
  });

const decodeAudio = async (inputPath) => {
  const buffer = await run(
    ffmpegPath,
    ['-hide_banner', '-loglevel', 'error', '-i', inputPath, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', 'pipe:1'],
    {collectStdout: true},
  );
  const samples = new Float32Array(Math.floor(buffer.length / 4));
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = buffer.readFloatLE(index * 4);
  }
  return samples;
};

// `backgroundColor`: solid fill; `transparent`: no backdrop at all (a
// background image is composited underneath instead); neither: default gradient.
const renderSvg = ({width, height, signal, frame, palette, backgroundColor = null, transparent = false}) => {
  const canvasSize = 640;
  const time = frame / 30;
  const orbPixels = Math.min(width, height) * 0.62;
  const scale = orbPixels / canvasSize;
  const offsetX = (width - canvasSize * scale) / 2;
  const offsetY = (height - canvasSize * scale) / 2;
  const haloRadius = orbPixels * (0.22 + signal.energy * 0.08);

  const particles = createOrbParticles({...signal, time, size: canvasSize, count: VIDEO_PARTICLE_COUNT, palette});
  const dots = particles
    .map(
      (particle) =>
        `<circle cx="${particle.x.toFixed(2)}" cy="${particle.y.toFixed(2)}" r="${particle.radius.toFixed(2)}" fill="${particle.color}" fill-opacity="${particle.opacity.toFixed(3)}"/>`,
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <radialGradient id="background" cx="50%" cy="50%" r="55%">
      <stop offset="0" stop-color="#0d1725"/>
      <stop offset="0.58" stop-color="#090d15"/>
      <stop offset="1" stop-color="#070a10"/>
    </radialGradient>
    <filter id="halo" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="${Math.round(orbPixels * 0.085)}"/></filter>
  </defs>
  ${transparent ? '' : `<rect width="${width}" height="${height}" fill="${backgroundColor || 'url(#background)'}"/>`}
  <circle cx="${width / 2}" cy="${height / 2}" r="${haloRadius}" fill="${palette[1]}" opacity="${(0.12 + signal.energy * 0.5).toFixed(3)}" filter="url(#halo)"/>
  <g transform="translate(${offsetX.toFixed(2)} ${offsetY.toFixed(2)}) scale(${scale.toFixed(6)})" style="mix-blend-mode:screen">${dots}</g>
</svg>`;
};

// Best-effort cleanup only: on Windows, folders inside a cloud-synced
// directory (OneDrive, etc.) can briefly hold a lock on files it just
// finished indexing, which turns a normal rmdir into EPERM/EBUSY. Retry a
// few times, but never let a stuck cleanup mark an otherwise successful
// render as failed — the video at outputPath is already done by this point.
export async function removeTemporaryFrames(directory) {
  try {
    await fs.rm(directory, {recursive: true, force: true, maxRetries: 6, retryDelay: 300});
  } catch (cleanupError) {
    console.warn(`Não foi possível remover os frames temporários em ${directory}:`, cleanupError.message);
  }
}

// Decodes the audio and returns one {energy, bass, mids, highs} per video frame.
export async function analyzeAudioFile(inputPath) {
  const samples = await decodeAudio(inputPath);
  if (!samples.length) throw new Error('O arquivo não contém áudio decodificável.');
  return analyzeAudioFrames(samples, 16000, VIDEO_FPS);
}

// Joins numbered frames (000000.png / .jpg …) with the original audio into the MP4.
export async function encodeFrames({framesDirectory, extension, inputPath, outputPath}) {
  await run(ffmpegPath, [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-framerate', String(VIDEO_FPS), '-start_number', '0', '-i', path.join(framesDirectory, `%06d.${extension}`),
    '-i', inputPath,
    '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', outputPath,
  ]);
}

// Server-side render, used by the particle style. (The fluid style is a
// WebGL scene: the browser renders its frames and the server only encodes.)
export async function renderVoiceOrbVideo({
  inputPath,
  outputPath,
  format,
  palette,
  backgroundColor = null,
  backgroundImagePath = null,
  onProgress = () => undefined,
}) {
  const {width, height} = FORMATS[format] || FORMATS.square;
  const colors = normalizePalette(palette);
  const framesDirectory = path.join(path.dirname(outputPath), 'frames');
  await fs.mkdir(framesDirectory, {recursive: true});

  try {
    onProgress(4);
    const signals = await analyzeAudioFile(inputPath);
    // Background image: decoded and cover-fitted once, reused for every frame.
    const backdrop = backgroundImagePath
      ? await sharp(backgroundImagePath).rotate().resize(width, height, {fit: 'cover'}).removeAlpha().png().toBuffer()
      : null;
    onProgress(12);

    const batchSize = 8;
    for (let start = 0; start < signals.length; start += batchSize) {
      const end = Math.min(signals.length, start + batchSize);
      await Promise.all(
        signals.slice(start, end).map((signal, offset) => {
          const frame = start + offset;
          const outputFile = path.join(framesDirectory, `${String(frame).padStart(6, '0')}.png`);
          const svg = Buffer.from(
            renderSvg({width, height, signal, frame, palette: colors, backgroundColor, transparent: Boolean(backdrop)}),
          );
          if (backdrop) {
            return sharp(backdrop).composite([{input: svg}]).png({compressionLevel: 3}).toFile(outputFile);
          }
          return sharp(svg).png({compressionLevel: 3}).toFile(outputFile);
        }),
      );
      onProgress(12 + Math.round((end / signals.length) * 60));
    }

    onProgress(76);
    await encodeFrames({framesDirectory, extension: 'png', inputPath, outputPath});
    onProgress(100);
  } finally {
    await removeTemporaryFrames(framesDirectory);
  }
}
