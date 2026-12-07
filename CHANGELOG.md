# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.
O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [1.0.0] - 2026-12-07

### Adicionado
- Upload de áudio (MP3, WAV, M4A, AAC, OGG e FLAC, até 100 MB) com prévia ao vivo via Web Audio API.
- Três estilos de esfera: **Fluido** e **Água** (cena WebGL com three.js e shaders) e **Partículas** (renderizado no servidor).
- Paletas de cores prontas e paleta personalizada com três cores.
- Fundo do vídeo: padrão, cor sólida ou imagem JPG/PNG/WebP (até 20 MB).
- Exportação MP4 (H.264 + AAC) nos formatos quadrado 1080×1080, vertical 1080×1920 e horizontal 1920×1080.
- FFmpeg incluído automaticamente via `@ffmpeg-installer/ffmpeg`.
- Testes de cálculo da esfera, paletas, partículas e renderização (`npm run check`).
- README em português e inglês com GIF e vídeo de demonstração.

[1.0.0]: https://github.com/fabiofigueredo/voiceorb/releases/tag/v1.0.0
