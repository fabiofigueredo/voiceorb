import crypto from 'node:crypto';
import {existsSync} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import multer from 'multer';
import {
  analyzeAudioFile,
  encodeFrames,
  ORB_STYLES,
  removeTemporaryFrames,
  renderVoiceOrbVideo,
} from './renderVideo.mjs';
import {normalizePalette} from '../src/orbPalettes.js';

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(serverDirectory, '..');
const runtimeDirectory = path.join(projectDirectory, 'runtime');
const uploadsDirectory = path.join(runtimeDirectory, 'uploads');
const jobsDirectory = path.join(runtimeDirectory, 'jobs');
const distDirectory = path.join(projectDirectory, 'dist');
const port = Number(process.env.PORT || 3001);
const jobs = new Map();

await fs.mkdir(uploadsDirectory, {recursive: true});
await fs.mkdir(jobsDirectory, {recursive: true});

const acceptedExtensions = new Set(['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac', '.mp4']);
const imageExtensions = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp'};
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const upload = multer({
  dest: uploadsDirectory,
  limits: {fileSize: 100 * 1024 * 1024, files: 2},
  fileFilter: (_request, file, callback) => {
    if (file.fieldname === 'background') {
      const accepted = Boolean(imageExtensions[file.mimetype]);
      callback(accepted ? null : new Error('A imagem de fundo deve ser JPG, PNG ou WebP.'), accepted);
      return;
    }
    const extension = path.extname(file.originalname).toLowerCase();
    const accepted = file.mimetype.startsWith('audio/') || acceptedExtensions.has(extension);
    callback(accepted ? null : new Error('Formato de áudio não suportado.'), accepted);
  },
});

// Frames of the fluid (WebGL) style arrive from the browser in batches.
const FRAME_NAME = /^(\d{6})\.jpg$/;
const frameUpload = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 15 * 1024 * 1024, files: 60},
  fileFilter: (_request, file, callback) => {
    const accepted = FRAME_NAME.test(file.originalname) && file.mimetype === 'image/jpeg';
    callback(accepted ? null : new Error('Quadro de vídeo inválido.'), accepted);
  },
});

const app = express();
app.disable('x-powered-by');
app.use(express.json());

let queue = Promise.resolve();

const publicJob = (job) => ({
  id: job.id,
  status: job.status,
  error: job.error,
  format: job.format,
  progress: job.progress,
  createdAt: job.createdAt,
  ...(job.frameCount ? {frameCount: job.frameCount} : {}),
  ...(job.status === 'completed' ? {downloadUrl: `/api/jobs/${job.id}/download`} : {}),
});

const failJob = (job, error) => {
  job.status = 'failed';
  job.progress = 0;
  job.error = error instanceof Error ? error.message : 'Falha inesperada durante a renderização.';
  console.error(`[${job.id}]`, error);
};

// Fluid style: the browser already rendered the frames; only encode them.
async function encodeJob(jobId) {
  const job = jobs.get(jobId);
  if (!job) return;

  try {
    job.status = 'processing';
    job.progress = 80;
    await encodeFrames({
      framesDirectory: job.framesDirectory,
      extension: 'jpg',
      inputPath: job.inputPath,
      outputPath: job.outputPath,
    });
    job.status = 'completed';
    job.progress = 100;
    job.completedAt = new Date().toISOString();
  } catch (error) {
    failJob(job, error);
  } finally {
    await removeTemporaryFrames(job.framesDirectory);
  }
}

async function renderJob(jobId) {
  const job = jobs.get(jobId);
  if (!job) return;

  try {
    job.status = 'processing';
    job.progress = 1;
    await renderVoiceOrbVideo({
      inputPath: job.inputPath,
      outputPath: job.outputPath,
      format: job.format,
      palette: job.palette,
      backgroundColor: job.backgroundColor,
      backgroundImagePath: job.backgroundImagePath,
      onProgress: (progress) => {
        job.progress = progress;
      },
    });

    job.status = 'completed';
    job.completedAt = new Date().toISOString();
  } catch (error) {
    failJob(job, error);
  }
}

app.get('/api/health', (_request, response) => {
  response.json({status: 'ok'});
});

app.post('/api/jobs', upload.fields([{name: 'audio', maxCount: 1}, {name: 'background', maxCount: 1}]), async (request, response) => {
  const audioFile = request.files?.audio?.[0];
  const backgroundFile = request.files?.background?.[0];
  if (!audioFile) {
    if (backgroundFile) await fs.rm(backgroundFile.path, {force: true});
    response.status(400).json({error: 'Envie um arquivo de áudio no campo “audio”.'});
    return;
  }

  const format = ['square', 'vertical', 'horizontal'].includes(request.body.format)
    ? request.body.format
    : 'square';
  const palette = normalizePalette(request.body.palette);
  const style = ORB_STYLES.includes(request.body.style) ? request.body.style : 'fluid';
  const id = crypto.randomUUID();
  const extension = acceptedExtensions.has(path.extname(audioFile.originalname).toLowerCase())
    ? path.extname(audioFile.originalname).toLowerCase()
    : '.audio';
  const inputName = `input${extension}`;
  const jobDirectory = path.join(jobsDirectory, id);
  const inputPath = path.join(jobDirectory, inputName);
  const outputPath = path.join(jobDirectory, 'voice-orb.mp4');
  await fs.mkdir(jobDirectory, {recursive: true});
  await fs.rename(audioFile.path, inputPath);

  // Optional backdrop (used by the server-rendered particle style; the WebGL
  // styles composite the background in the browser).
  const backgroundColor = HEX_COLOR.test(request.body.backgroundColor || '') ? request.body.backgroundColor : null;
  let backgroundImagePath = null;
  if (backgroundFile) {
    backgroundImagePath = path.join(jobDirectory, `background${imageExtensions[backgroundFile.mimetype]}`);
    await fs.rename(backgroundFile.path, backgroundImagePath);
  }

  const job = {
    id,
    status: 'queued',
    progress: 0,
    format,
    palette,
    style,
    backgroundColor,
    backgroundImagePath,
    inputName,
    inputPath,
    outputPath,
    createdAt: new Date().toISOString(),
  };
  jobs.set(id, job);

  if (style === 'particles') {
    queue = queue.then(() => renderJob(id));
    response.status(202).json(publicJob(job));
    return;
  }

  // Fluid: analyze now and hand the per-frame signals to the browser, which
  // renders the WebGL frames and sends them back.
  try {
    const signals = await analyzeAudioFile(inputPath);
    job.status = 'awaiting_frames';
    job.frameCount = signals.length;
    job.framesDirectory = path.join(jobDirectory, 'frames');
    await fs.mkdir(job.framesDirectory, {recursive: true});
    response.status(202).json({...publicJob(job), signals});
  } catch (error) {
    failJob(job, error);
    response.status(400).json({error: job.error});
  }
});

const awaitingFramesJob = (request, response) => {
  const job = jobs.get(request.params.id);
  if (!job || job.status !== 'awaiting_frames') {
    response.status(409).json({error: 'Esta renderização não está aguardando quadros.'});
    return null;
  }
  return job;
};

app.post('/api/jobs/:id/frames', frameUpload.array('frames'), async (request, response) => {
  const job = awaitingFramesJob(request, response);
  if (!job) return;

  for (const file of request.files || []) {
    const index = Number(FRAME_NAME.exec(file.originalname)[1]);
    if (index >= job.frameCount) {
      response.status(400).json({error: 'Quadro fora do intervalo do áudio.'});
      return;
    }
    await fs.writeFile(path.join(job.framesDirectory, file.originalname), file.buffer);
  }
  response.json({received: request.files?.length || 0});
});

app.post('/api/jobs/:id/finalize', async (request, response) => {
  const job = awaitingFramesJob(request, response);
  if (!job) return;

  const received = (await fs.readdir(job.framesDirectory)).filter((name) => FRAME_NAME.test(name)).length;
  if (received !== job.frameCount) {
    response.status(400).json({error: `Faltam quadros: recebidos ${received} de ${job.frameCount}.`});
    return;
  }
  job.status = 'queued';
  job.progress = 80;
  queue = queue.then(() => encodeJob(job.id));
  response.status(202).json(publicJob(job));
});

app.get('/api/jobs/:id', (request, response) => {
  const job = jobs.get(request.params.id);
  if (!job) {
    response.status(404).json({error: 'Renderização não encontrada.'});
    return;
  }
  response.json(publicJob(job));
});

app.get('/api/jobs/:id/download', (request, response) => {
  const job = jobs.get(request.params.id);
  if (!job || job.status !== 'completed' || !existsSync(job.outputPath)) {
    response.status(404).json({error: 'O vídeo ainda não está disponível.'});
    return;
  }
  response.download(job.outputPath, `voice-orb-${job.id.slice(0, 8)}.mp4`);
});

app.use((error, _request, response, _next) => {
  const message = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
    ? 'O áudio deve ter no máximo 100 MB.'
    : error.message || 'Não foi possível processar o arquivo.';
  response.status(400).json({error: message});
});

if (existsSync(distDirectory)) {
  app.use(express.static(distDirectory));
  app.get('*', (_request, response) => response.sendFile(path.join(distDirectory, 'index.html')));
}

app.listen(port, '0.0.0.0', () => {
  console.log(`Voice Orb renderer disponível em http://localhost:${port}`);
});
