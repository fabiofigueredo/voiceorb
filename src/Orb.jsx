import {useEffect, useRef} from 'react';
import {createFluidOrbScene} from './fluidOrbScene.js';
import {createOrbParticles} from './orbParticles.js';
import {normalizePalette} from './orbPalettes.js';

const SIZE = 420;
const PARTICLE_COUNT = 3200;
// Orb diameter relative to the preview canvas (matches the particle orb).
const PREVIEW_FILL = 0.6;

function ParticleCanvas({signals, time, colors, paletteKey}) {
  const {energy, bass, mids, highs} = signals;
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== SIZE * dpr) {
      canvas.width = SIZE * dpr;
      canvas.height = SIZE * dpr;
    }

    const context = canvas.getContext('2d');
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, SIZE, SIZE);
    context.globalCompositeOperation = 'lighter';

    const particles = createOrbParticles({time, energy, bass, mids, highs, size: SIZE, count: PARTICLE_COUNT, palette: colors});
    for (const particle of particles) {
      context.globalAlpha = particle.opacity;
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }, [time, energy, bass, mids, highs, paletteKey]);

  return <canvas ref={canvasRef} className="orb-canvas" role="img" aria-label="Esfera de partículas reagindo ao áudio" />;
}

function FluidCanvas({signals, time, colors, paletteKey, variant}) {
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);

  useEffect(() => {
    const scene = createFluidOrbScene({
      canvas: canvasRef.current,
      width: SIZE,
      height: SIZE,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      fill: PREVIEW_FILL,
      variant,
    });
    sceneRef.current = scene;
    return () => {
      sceneRef.current = null;
      scene.dispose();
    };
  }, [variant]);

  useEffect(() => {
    sceneRef.current?.setPalette(colors);
  }, [paletteKey, variant]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.update({...signals, time});
    scene.render();
  }, [signals, time, paletteKey, variant]);

  return <canvas ref={canvasRef} className="orb-canvas" role="img" aria-label="Esfera fluida 3D reagindo ao áudio" />;
}

export function Orb({signals, time, palette, variant = 'fluid'}) {
  const colors = normalizePalette(palette);
  const paletteKey = colors.join(',');
  const isFluid = variant === 'fluid' || variant === 'water';
  const glowOpacity = 0.12 + signals.energy * 0.5;
  const glowScale = 0.86 + signals.energy * 0.42;

  return (
    <div className="orb-wrap">
      {!isFluid && (
        <div className="orb-halo" style={{opacity: glowOpacity, transform: `scale(${glowScale})`, background: colors[1]}} />
      )}
      {isFluid ? (
        // A new canvas per variant: a WebGL context can't be reused after dispose.
        <FluidCanvas key={variant} signals={signals} time={time} colors={colors} paletteKey={paletteKey} variant={variant} />
      ) : (
        <ParticleCanvas signals={signals} time={time} colors={colors} paletteKey={paletteKey} />
      )}
    </div>
  );
}
