# Voice Orb Studio

[![Release](https://img.shields.io/github/v/release/fabiofigueredo/voiceorb?label=release)](https://github.com/fabiofigueredo/voiceorb/releases)
[![CI](https://github.com/fabiofigueredo/voiceorb/actions/workflows/ci.yml/badge.svg)](https://github.com/fabiofigueredo/voiceorb/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node.js 22+](https://img.shields.io/badge/node-%E2%89%A522-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![three.js](https://img.shields.io/badge/three.js-WebGL-000000?logo=three.js&logoColor=white)
![No AI](https://img.shields.io/badge/AI-not%20used-2ea44f)
![No account](https://img.shields.io/badge/account-not%20required-2ea44f)
![Zero tokens](https://img.shields.io/badge/tokens-zero-2ea44f)

[Português](README.md) · **English**

[![Voice Orb Studio in action: the Fluid, Water and Particles styles reacting to music](docs/media/voice-orb-demo.gif)](docs/media/voice-orb-demo.mp4)

▶️ [Watch the presentation video with sound (30 s, MP4)](docs/media/voice-orb-demo.mp4)

A local application that takes a voice file and generates an MP4 video with an abstract orb synchronized to the audio.

> [!IMPORTANT]
> **No AI is used to generate the orb.** The animation is pure math: the audio is measured on your machine (energy, bass, mids and highs) and those numbers drive the orb through shaders and procedural noise.
>
> - 🚫🤖 **No AI**: no generative models, transcription, speech synthesis or AI APIs.
> - 🚫👤 **No account**: no sign-up, login or API key needed.
> - 🚫🪙 **Zero tokens**: no credits, tokens or subscription to spend. It is free and unlimited.
> - 🔒 **Offline and private**: your audio never leaves your computer; after `npm install`, it works without internet.

## Highlights

- 🎙️ **Audio in, video out**: upload MP3, WAV, M4A, AAC, OGG or FLAC and get an MP4 ready for social media.
- 🧮 **No AI, no account, no tokens**: the orb comes from math on the audio, rendered 100% on your machine.
- 🌊 **Three orb styles**: Fluid, Water and Particles, with a live preview in the browser.
- 🎨 **Palettes and backgrounds**: ready-made palettes or three colors of your own; default background, solid color or image.
- 📐 **Three formats**: square (1080×1080), vertical (1080×1920) and landscape (1920×1080).
- 📦 **No FFmpeg setup**: the right binary is installed with the dependencies.

## Requirements

- Node.js 22 or later.
- npm.
- About 1 GB of free space for dependencies and temporary files.
- Windows 10/11, macOS or Linux.

The project automatically installs a compatible FFmpeg build inside `node_modules`. You don't need to install or configure FFmpeg on your system.

## Quick start

1. Clone the repository (`git clone https://github.com/fabiofigueredo/voiceorb.git`) or extract the ZIP.
2. Open a terminal inside the `voiceorb` folder.
3. Install the dependencies:

   ```bash
   npm install
   ```

4. Start the application:

   ```bash
   npm run dev
   ```

5. Open `http://localhost:5173`.
6. Select an MP3, WAV, M4A, AAC, OGG or FLAC file.
7. Play the audio to see the orb react.
8. Choose the format, the orb style (**Fluid**, **Water** or **Particles**), the video background (**Default**, a **Color** or an **Image** — JPG/PNG/WebP up to 20 MB, scaled to cover the frame) and the colors (a ready-made palette or **Yours**, with three custom colors), then click **Generate MP4 video**.
9. When processing finishes, click **Download MP4**.

To stop, press `Ctrl+C` in the terminal.

> The interface is in Portuguese. In the app, the styles are labeled **Fluido**, **Água** and **Partículas**, the backgrounds **Padrão**, **Cor** and **Imagem**, the custom palette **Sua**, and the buttons **Gerar vídeo MP4** and **Baixar MP4**.

## Running the production build

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3001`.

## Project validation

```bash
npm run check
```

This command runs the orb math tests and builds the optimized version of the interface.

## How it works

- The browser uses the Web Audio API for the preview while the audio plays.
- When you generate the video, the file is sent only to the local server.
- The server temporarily converts the audio into PCM samples to measure energy, bass, mids and highs.
- Each frame is drawn as SVG, converted to PNG and piped to the bundled FFmpeg.
- The final video uses H.264, AAC audio and the MP4 container.
- Temporary files live in `runtime/` and are not versioned.

## Output formats

| Option | Resolution |
| --- | --- |
| Square | 1080 × 1080 |
| Vertical | 1080 × 1920 |
| Horizontal | 1920 × 1080 |

## Customizing the look

There are three orb styles:

- **Fluid** (default): a solid, matte mass with wavy bands, lit in 3D with [three.js](https://threejs.org) and generated live from the audio.
- **Water**: a transparent fluid that reflects and refracts the colors of the chosen palette, with a reflective rim, highlights and caustics.
- **Particles**: a sphere of points with 3D noise texture, rim glow and spikes that react to the audio.

Fluid and Water are the same WebGL scene (`src/fluidOrbScene.js`): a high-resolution sphere deformed on the GPU by a vertex shader. That is why videos in these styles are rendered **in the browser**. The server analyzes the audio, the browser draws each frame at the final resolution using the same scene as the preview (`src/exportFluidVideo.js`) and uploads the frames, and the server assembles the MP4 with FFmpeg. Keep the tab open while the video is being generated. The Particles style is still rendered on the server (`server/renderVideo.mjs`).

- Interface colors and appearance: `src/styles.css`.
- Shape and motion of Fluid and Water: the `orbRadius` function in `src/fluidOrbScene.js` (Water parameters in the `#ifdef WATER` block). The material, lights and water shader (`WATER_FRAGMENT`) live in the same file.
- Shape, density and noise/"veins" of Particles: `src/orbParticles.js` (`createOrbParticles`).
- Color palettes available in the interface: `src/orbPalettes.js` (`ORB_PALETTES`, colors from light to shadow). The chosen palette applies to both the preview and the video.
- Preview drawing (canvas): `src/Orb.jsx` — `PARTICLE_COUNT` controls the density in the browser.
- Video drawing (SVG → PNG via sharp): `server/renderVideo.mjs` — `VIDEO_PARTICLE_COUNT` controls the density in the exported video; higher values make the orb denser but increase the render time of each frame.
- Strength of the audio reactions: `src/orbMath.js` (band extraction) and the noise and spike parameters in `src/orbParticles.js` (`SPIKE_COUNT`, `SPIKE_WIDTH` and the height in `spikeLevels`).

## Troubleshooting

### Port 5173 or 3001 is already in use

Stop the process using the port and run `npm run dev` again.

### The message says FFmpeg was not found

Delete only the `node_modules` folder, run `npm install` again and restart the application. The correct executable is installed for Windows, macOS or Linux.

### The preview works, but the video is not generated

Check the terminal where `npm run dev` is running. The message shown there usually tells you whether the file was not recognized or the dependency install was incomplete.

### MVP limits

- The per-file limit is 100 MB.
- Jobs exist only while the server is running.
- Renders are processed one at a time to avoid excessive memory use.
- The uploaded audio and the MP4 stay in `runtime/`; intermediate frames are removed automatically.

## Contributing

Contributions are welcome! Read the [contributing guide](CONTRIBUTING.md), open an [issue](https://github.com/fabiofigueredo/voiceorb/issues) to report bugs or suggest ideas, and run `npm run check` before sending a pull request. Release history lives in the [CHANGELOG](CHANGELOG.md).

## License

Released under the [MIT](LICENSE) license. © 2026 Fábio de Souza Figueredo.
