import {useEffect, useRef, useState} from 'react';
import {Orb} from './Orb.jsx';
import {extractBrowserBands} from './orbMath.js';
import {exportFluidFrames} from './exportFluidVideo.js';
import {DEFAULT_PALETTE, ORB_PALETTES} from './orbPalettes.js';

const CUSTOM_LABELS = ['Luz', 'Meio', 'Sombra'];

const BACKGROUND_MODES = {
  default: 'Padrão',
  color: 'Cor',
  image: 'Imagem',
};
const BACKGROUND_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BACKGROUND_IMAGE_BYTES = 20 * 1024 * 1024;

const ORB_STYLES = {
  fluid: 'Fluido',
  water: 'Água',
  particles: 'Partículas',
};

const INITIAL_SIGNALS = {energy: 0.08, bass: 0.05, mids: 0.04, highs: 0.03};

const FORMAT_SIZES = {
  square: {width: 1080, height: 1080},
  vertical: {width: 1080, height: 1920},
  horizontal: {width: 1920, height: 1080},
};

const FORMAT_LABELS = {
  square: 'Quadrado · 1080 × 1080',
  vertical: 'Vertical · 1080 × 1920',
  horizontal: 'Horizontal · 1920 × 1080',
};

function readableSize(bytes) {
  if (!bytes) return '';
  const megabytes = bytes / 1024 / 1024;
  return `${megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB`;
}

export default function App() {
  const [file, setFile] = useState(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [format, setFormat] = useState('square');
  const [orbStyle, setOrbStyle] = useState('fluid');
  const [paletteId, setPaletteId] = useState('cobalto');
  const [customColors, setCustomColors] = useState([DEFAULT_PALETTE[0], DEFAULT_PALETTE[1], DEFAULT_PALETTE[3]]);
  const [backgroundMode, setBackgroundMode] = useState('default');
  const [backgroundColor, setBackgroundColor] = useState('#0b1220');
  const [backgroundImage, setBackgroundImage] = useState(null);
  const [backgroundImageUrl, setBackgroundImageUrl] = useState('');
  const [signals, setSignals] = useState(INITIAL_SIGNALS);
  const [time, setTime] = useState(0);
  const [job, setJob] = useState(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const audioRef = useRef(null);
  const audioGraphRef = useRef(null);
  const animationRef = useRef(null);
  const signalsRef = useRef(INITIAL_SIGNALS);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      audioGraphRef.current?.context?.close();
    };
  }, [audioUrl]);

  useEffect(() => {
    if (!job || !['queued', 'processing'].includes(job.status)) return undefined;

    const timer = setInterval(async () => {
      try {
        const response = await fetch(`/api/jobs/${job.id}`);
        const nextJob = await response.json();
        if (!response.ok) throw new Error(nextJob.error || 'Não foi possível consultar o vídeo.');
        setJob(nextJob);
      } catch (requestError) {
        setError(requestError.message);
        clearInterval(timer);
      }
    }, 1200);

    return () => clearInterval(timer);
  }, [job]);

  const palette = paletteId === 'custom' ? customColors : ORB_PALETTES[paletteId].colors;

  useEffect(() => () => {
    if (backgroundImageUrl) URL.revokeObjectURL(backgroundImageUrl);
  }, [backgroundImageUrl]);

  // What the video's backdrop will be; null keeps each style's default.
  const background =
    backgroundMode === 'color'
      ? {color: backgroundColor}
      : backgroundMode === 'image' && backgroundImage
        ? {imageFile: backgroundImage}
        : null;

  const stageBackgroundStyle = !background
    ? undefined
    : background.color
      ? {background: background.color}
      : {background: `#0b1220 url("${backgroundImageUrl}") center / cover no-repeat`};

  const applyBackgroundImage = (nextFile) => {
    if (!nextFile) return;
    if (!BACKGROUND_IMAGE_TYPES.includes(nextFile.type)) {
      setError('A imagem de fundo deve ser JPG, PNG ou WebP.');
      return;
    }
    if (nextFile.size > MAX_BACKGROUND_IMAGE_BYTES) {
      setError('A imagem de fundo deve ter no máximo 20 MB.');
      return;
    }
    setError('');
    setBackgroundImage(nextFile);
    setBackgroundImageUrl(URL.createObjectURL(nextFile));
  };

  const applyFile = (nextFile) => {
    if (!nextFile) return;
    if (!nextFile.type.startsWith('audio/') && !/\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(nextFile.name)) {
      setError('Selecione um arquivo de áudio em MP3, WAV, M4A, AAC, OGG ou FLAC.');
      return;
    }
    if (nextFile.size > 100 * 1024 * 1024) {
      setError('O arquivo deve ter no máximo 100 MB.');
      return;
    }

    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const nextUrl = URL.createObjectURL(nextFile);
    setFile(nextFile);
    setAudioUrl(nextUrl);
    setJob(null);
    setError('');
    setSignals(INITIAL_SIGNALS);
    signalsRef.current = INITIAL_SIGNALS;
  };

  const ensureAudioGraph = async () => {
    if (audioGraphRef.current) {
      await audioGraphRef.current.context.resume();
      return audioGraphRef.current;
    }

    const element = audioRef.current;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const context = new AudioContextClass();
    const source = context.createMediaElementSource(element);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.78;
    source.connect(analyser);
    analyser.connect(context.destination);
    const data = new Uint8Array(analyser.frequencyBinCount);
    audioGraphRef.current = {context, analyser, data};
    await context.resume();
    return audioGraphRef.current;
  };

  const animatePreview = async () => {
    const graph = await ensureAudioGraph();
    const tick = () => {
      const element = audioRef.current;
      graph.analyser.getByteFrequencyData(graph.data);
      const next = extractBrowserBands(graph.data, graph.context.sampleRate);
      const previous = signalsRef.current;
      const attack = next.energy > previous.energy ? 0.48 : 0.14;
      const eased = {
        energy: previous.energy + (next.energy - previous.energy) * attack,
        bass: previous.bass + (next.bass - previous.bass) * 0.3,
        mids: previous.mids + (next.mids - previous.mids) * 0.32,
        highs: previous.highs + (next.highs - previous.highs) * 0.26,
      };
      signalsRef.current = eased;
      setSignals(eased);
      setTime(element?.currentTime || performance.now() / 1000);
      animationRef.current = requestAnimationFrame(tick);
    };

    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    animationRef.current = requestAnimationFrame(tick);
  };

  const settlePreview = () => {
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    let remaining = 28;
    const settle = () => {
      const previous = signalsRef.current;
      const next = {
        energy: previous.energy * 0.84,
        bass: previous.bass * 0.82,
        mids: previous.mids * 0.82,
        highs: previous.highs * 0.8,
      };
      signalsRef.current = next;
      setSignals(next);
      setTime((current) => current + 1 / 60);
      remaining -= 1;
      if (remaining > 0) animationRef.current = requestAnimationFrame(settle);
    };
    animationRef.current = requestAnimationFrame(settle);
  };

  const generateVideo = async () => {
    if (!file) return;
    setError('');
    setJob({status: 'uploading'});

    try {
      const body = new FormData();
      body.append('audio', file);
      body.append('format', format);
      body.append('palette', palette.join(','));
      body.append('style', orbStyle);
      // The server only needs the backdrop for the particle style; the 3D
      // styles composite it in the browser while rendering their frames.
      if (orbStyle === 'particles' && background?.color) body.append('backgroundColor', background.color);
      if (orbStyle === 'particles' && background?.imageFile) body.append('background', background.imageFile);
      const response = await fetch('/api/jobs', {method: 'POST', body});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Não foi possível iniciar a renderização.');

      if (result.status !== 'awaiting_frames') {
        setJob(result);
        return;
      }

      // Fluid style: render the WebGL frames here, at the final size, with
      // the same scene as the preview, then let the server encode the MP4.
      const {signals, ...created} = result;
      setJob({...created, status: 'rendering', progress: 0});
      await exportFluidFrames({
        jobId: created.id,
        signals,
        ...FORMAT_SIZES[format],
        palette,
        variant: orbStyle,
        background: background || {},
        onProgress: (ratio) => setJob((current) => ({...current, progress: Math.round(ratio * 80)})),
      });
      const finalize = await fetch(`/api/jobs/${created.id}/finalize`, {method: 'POST'});
      const finalized = await finalize.json();
      if (!finalize.ok) throw new Error(finalized.error || 'Não foi possível montar o vídeo.');
      setJob(finalized);
    } catch (requestError) {
      setJob(null);
      setError(requestError.message);
    }
  };

  const statusText = {
    uploading: 'Analisando o áudio…',
    rendering: 'Renderizando a esfera 3D…',
    queued: 'Vídeo na fila…',
    processing: 'Gerando o vídeo…',
    completed: 'Vídeo pronto',
    failed: 'A renderização falhou',
  }[job?.status];

  const isWorking = job && ['uploading', 'rendering', 'queued', 'processing'].includes(job.status);

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-mark" aria-hidden="true">
          <span style={{background: `linear-gradient(145deg, ${palette[0]}, ${palette[1]} 50%, ${palette[palette.length - 1]})`}} />
        </div>
        <div>
          <p className="eyebrow">VOICE ORB</p>
        </div>
      </header>

      <section className="studio" aria-label="Estúdio de animação de voz">
        <div
          className={`stage stage--${format} stage--${orbStyle}${background ? ' stage--custom-bg' : ''}`}
          style={stageBackgroundStyle}
        >
          <div className="stage-grid" />
          <Orb signals={signals} time={time} palette={palette} variant={orbStyle} />
          <div className="stage-status">
            <span className={file ? 'status-dot status-dot--active' : 'status-dot'} />
            {file ? 'Prévia conectada ao áudio' : 'Aguardando áudio'}
          </div>
        </div>

        <aside className="control-panel">
          <div className="step-heading">
            <span>01</span>
            <div>
              <h2>Escolha a voz</h2>
              <p>O arquivo será usado sem alterar seu conteúdo.</p>
            </div>
          </div>

          <label
            className={dragging ? 'dropzone dropzone--active' : 'dropzone'}
            onDragEnter={(event) => {event.preventDefault(); setDragging(true);}}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              applyFile(event.dataTransfer.files?.[0]);
            }}
          >
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
              onChange={(event) => applyFile(event.target.files?.[0])}
            />
            <span className="upload-symbol" aria-hidden="true">↑</span>
            <strong>{file ? file.name : 'Solte o áudio aqui'}</strong>
            <span>{file ? readableSize(file.size) : 'ou clique para selecionar · até 100 MB'}</span>
          </label>

          {audioUrl && (
            <audio
              ref={audioRef}
              className="audio-player"
              src={audioUrl}
              controls
              onPlay={animatePreview}
              onPause={settlePreview}
              onEnded={settlePreview}
            />
          )}

          <div className="divider" />

          <div className="step-heading">
            <span>02</span>
            <div>
              <h2>Defina o quadro</h2>
              <p>Escolha o formato, o estilo e as cores da esfera.</p>
            </div>
          </div>

          <label className="field-label" htmlFor="format">Formato do vídeo</label>
          <select id="format" value={format} onChange={(event) => setFormat(event.target.value)}>
            {Object.entries(FORMAT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>

          <fieldset className="style-field">
            <legend className="field-label">Estilo da esfera</legend>
            <div className="segmented">
              {Object.entries(ORB_STYLES).map(([value, label]) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="orb-style"
                    value={value}
                    checked={orbStyle === value}
                    onChange={() => setOrbStyle(value)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="palette-field">
            <legend className="field-label">Cores da esfera</legend>
            <div className="palette-options">
              {Object.entries(ORB_PALETTES).map(([id, option]) => (
                <label key={id} className="palette-option" title={option.label}>
                  <input
                    type="radio"
                    name="palette"
                    value={id}
                    checked={paletteId === id}
                    onChange={() => setPaletteId(id)}
                  />
                  <span
                    className="palette-swatch"
                    style={{background: `linear-gradient(145deg, ${option.colors.join(', ')})`}}
                  />
                  <span className="palette-name">{option.label}</span>
                </label>
              ))}
              <label className="palette-option" title="Personalizada">
                <input
                  type="radio"
                  name="palette"
                  value="custom"
                  checked={paletteId === 'custom'}
                  onChange={() => setPaletteId('custom')}
                />
                <span
                  className="palette-swatch palette-swatch--custom"
                  style={{background: `linear-gradient(145deg, ${customColors.join(', ')})`}}
                />
                <span className="palette-name">Sua</span>
              </label>
            </div>

            {paletteId === 'custom' && (
              <div className="custom-colors">
                {customColors.map((color, index) => (
                  <label key={CUSTOM_LABELS[index]} className="custom-color">
                    <input
                      type="color"
                      value={color}
                      onChange={(event) => {
                        const next = [...customColors];
                        next[index] = event.target.value;
                        setCustomColors(next);
                      }}
                    />
                    <span>{CUSTOM_LABELS[index]}</span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="style-field">
            <legend className="field-label">Fundo do vídeo</legend>
            <div className="segmented">
              {Object.entries(BACKGROUND_MODES).map(([value, label]) => (
                <label key={value}>
                  <input
                    type="radio"
                    name="background-mode"
                    value={value}
                    checked={backgroundMode === value}
                    onChange={() => setBackgroundMode(value)}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {backgroundMode === 'color' && (
              <label className="custom-color background-option">
                <input type="color" value={backgroundColor} onChange={(event) => setBackgroundColor(event.target.value)} />
                <span>Cor do fundo · {backgroundColor.toUpperCase()}</span>
              </label>
            )}

            {backgroundMode === 'image' && (
              <label className="custom-color background-option background-image-picker">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => applyBackgroundImage(event.target.files?.[0])}
                />
                {backgroundImageUrl ? (
                  <span className="background-thumb" style={{backgroundImage: `url("${backgroundImageUrl}")`}} aria-hidden="true" />
                ) : (
                  <span className="background-thumb background-thumb--empty" aria-hidden="true">+</span>
                )}
                <span>{backgroundImage ? backgroundImage.name : 'Escolher imagem · JPG, PNG ou WebP'}</span>
              </label>
            )}
          </fieldset>

          <button className="render-button" type="button" disabled={!file || isWorking} onClick={generateVideo}>
            {isWorking ? statusText : 'Gerar vídeo MP4'}
            <span aria-hidden="true">→</span>
          </button>

          {job && (
            <div className={`job-status job-status--${job.status}`} aria-live="polite">
              <div>
                <strong>{statusText}</strong>
                {['rendering', 'processing'].includes(job.status) && (
                  <span>
                    {job.progress || 0}% · {job.status === 'rendering' ? 'mantenha esta aba aberta.' : 'isso pode levar alguns minutos.'}
                  </span>
                )}
                {job.status === 'failed' && <span>{job.error}</span>}
              </div>
              {job.status === 'completed' && (
                <a className="download-link" href={job.downloadUrl}>Baixar MP4</a>
              )}
            </div>
          )}

          {error && <p className="error-message" role="alert">{error}</p>}
        </aside>
      </section>

      <footer>
        <span>Áudio original</span>
        <span>30 FPS</span>
        <span>H.264 + AAC</span>
        <span>Renderização local</span>
      </footer>
    </main>
  );
}
