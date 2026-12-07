import {createFluidOrbScene, FLUID_BACKGROUND} from './fluidOrbScene.js';

const FPS = 30;
const FRAMES_PER_UPLOAD = 30;
// Orb diameter relative to the shorter side of the video.
const VIDEO_FILL = 0.44;

const canvasToJpeg = (canvas) =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Não foi possível capturar o quadro.'))), 'image/jpeg', 0.95);
  });

const uploadFrames = async (jobId, frames) => {
  const body = new FormData();
  for (const {index, blob} of frames) body.append('frames', blob, `${String(index).padStart(6, '0')}.jpg`);
  const response = await fetch(`/api/jobs/${jobId}/frames`, {method: 'POST', body});
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || 'Falha ao enviar os quadros do vídeo.');
  }
};

/**
 * Renders every frame of the fluid orb at the video's final resolution with
 * the same three.js scene as the preview, driven by the server's per-frame
 * audio analysis, and uploads them in batches for the server to encode.
 */
// Paints the backdrop once: a solid color, or an image scaled to cover the
// frame (centered crop), like CSS `background-size: cover`.
const paintBackdrop = (context, width, height, {color, image}) => {
  context.fillStyle = color || FLUID_BACKGROUND;
  context.fillRect(0, 0, width, height);
  if (!image) return;
  const scale = Math.max(width / image.width, height / image.height);
  const drawWidth = image.width * scale;
  const drawHeight = image.height * scale;
  context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
};

export async function exportFluidFrames({
  jobId,
  signals,
  width,
  height,
  palette,
  variant = 'fluid',
  background = {},
  onProgress = () => undefined,
}) {
  // The orb renders on a transparent WebGL canvas and is composited over the
  // chosen backdrop on a 2D canvas, which is what gets captured.
  const orbCanvas = document.createElement('canvas');
  const scene = createFluidOrbScene({
    canvas: orbCanvas,
    width,
    height,
    fill: VIDEO_FILL,
    preserveDrawingBuffer: true,
    variant,
  });
  scene.setPalette(palette);

  const image = background.imageFile ? await createImageBitmap(background.imageFile) : null;
  const backdrop = document.createElement('canvas');
  backdrop.width = width;
  backdrop.height = height;
  paintBackdrop(backdrop.getContext('2d'), width, height, {color: background.color, image});
  image?.close();

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');

  try {
    let pending = [];
    for (let index = 0; index < signals.length; index += 1) {
      scene.update({...signals[index], time: index / FPS});
      scene.render();
      context.drawImage(backdrop, 0, 0);
      context.drawImage(orbCanvas, 0, 0);
      pending.push({index, blob: await canvasToJpeg(canvas)});

      if (pending.length === FRAMES_PER_UPLOAD || index === signals.length - 1) {
        await uploadFrames(jobId, pending);
        pending = [];
        onProgress((index + 1) / signals.length);
      }
    }
  } finally {
    scene.dispose();
  }
}
