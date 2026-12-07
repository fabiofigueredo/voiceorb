# Voice Orb Studio

[![Release](https://img.shields.io/github/v/release/fabiofigueredo/voiceorb?label=release)](https://github.com/fabiofigueredo/voiceorb/releases)
[![CI](https://github.com/fabiofigueredo/voiceorb/actions/workflows/ci.yml/badge.svg)](https://github.com/fabiofigueredo/voiceorb/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue.svg)](LICENSE)
![Node.js 22+](https://img.shields.io/badge/node-%E2%89%A522-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![three.js](https://img.shields.io/badge/three.js-WebGL-000000?logo=three.js&logoColor=white)
![Sem IA](https://img.shields.io/badge/IA-n%C3%A3o%20utiliza-2ea44f)
![Sem conta](https://img.shields.io/badge/conta-n%C3%A3o%20precisa-2ea44f)
![Zero tokens](https://img.shields.io/badge/tokens-zero-2ea44f)

**Português** · [English](README.en.md)

[![Voice Orb Studio em ação: os estilos Fluido, Água e Partículas reagindo à música](docs/media/voice-orb-demo.gif)](docs/media/voice-orb-demo.mp4)

▶️ [Assista ao vídeo de apresentação com som (30 s, MP4)](docs/media/voice-orb-demo.mp4)

Aplicação local que recebe um arquivo de voz e gera um vídeo MP4 com uma esfera abstrata sincronizada ao áudio.

> [!IMPORTANT]
> **Nenhuma IA é usada para gerar a esfera.** A animação é matemática pura: o áudio é medido na sua máquina (energia, graves, médios e agudos) e esses números movem a esfera com shaders e ruído procedural.
>
> - 🚫🤖 **Sem IA**: nada de modelos generativos, transcrição, síntese de voz ou APIs de IA.
> - 🚫👤 **Sem conta**: não precisa de cadastro, login nem chave de API.
> - 🚫🪙 **Zero tokens**: não há consumo de créditos, tokens ou assinatura. É gratuito e ilimitado.
> - 🔒 **Offline e privado**: seu áudio nunca sai do computador; depois do `npm install`, funciona sem internet.

## Destaques

- 🎙️ **Áudio vira vídeo**: envie MP3, WAV, M4A, AAC, OGG ou FLAC e receba um MP4 pronto para redes sociais.
- 🧮 **Sem IA, sem conta, sem tokens**: a esfera nasce de cálculo sobre o áudio, renderizada 100% na sua máquina.
- 🌊 **Três estilos de esfera**: Fluido, Água e Partículas, com prévia ao vivo no navegador.
- 🎨 **Paletas e fundos**: paletas prontas ou três cores suas; fundo padrão, cor sólida ou imagem.
- 📐 **Três formatos**: quadrado (1080×1080), vertical (1080×1920) e horizontal (1920×1080).
- 📦 **Sem configuração de FFmpeg**: o executável correto é instalado junto com as dependências.

## Requisitos

- Node.js 22 ou superior.
- npm.
- Aproximadamente 1 GB livre para dependências e arquivos temporários.
- Windows 10/11, macOS ou Linux.

O projeto instala automaticamente uma versão compatível do FFmpeg dentro de `node_modules`. Não é necessário instalar ou configurar o FFmpeg no sistema.

## Teste rápido

1. Clone o repositório (`git clone https://github.com/fabiofigueredo/voiceorb.git`) ou extraia o ZIP.
2. Abra um terminal dentro da pasta `voiceorb`.
3. Instale as dependências:

   ```bash
   npm install
   ```

4. Inicie a aplicação:

   ```bash
   npm run dev
   ```

5. Abra `http://localhost:5173`.
6. Selecione um arquivo MP3, WAV, M4A, AAC, OGG ou FLAC.
7. Reproduza o áudio para testar a reação da esfera.
8. Escolha o formato, o estilo da esfera (**Fluido**, **Água** ou **Partículas**), o fundo do vídeo (**Padrão**, uma **Cor** ou uma **Imagem** JPG/PNG/WebP de até 20 MB, ajustada para cobrir o quadro) e as cores (uma paleta pronta ou **Sua**, com três cores personalizadas) e clique em **Gerar vídeo MP4**.
9. Quando o processamento terminar, clique em **Baixar MP4**.

Para encerrar, pressione `Ctrl+C` no terminal.

## Executar como versão de produção

```bash
npm install
npm run build
npm start
```

Abra `http://localhost:3001`.

## Validação do projeto

```bash
npm run check
```

Esse comando executa os testes do cálculo da esfera e gera a versão otimizada da interface.

## Como funciona

- O navegador usa Web Audio API para a prévia enquanto o áudio toca.
- Ao gerar o vídeo, o arquivo é enviado apenas para o servidor local.
- O servidor converte temporariamente o áudio em amostras PCM para medir energia, graves, médios e agudos.
- Cada frame é desenhado como SVG, convertido para PNG e enviado ao FFmpeg incluído no projeto.
- O vídeo final usa H.264, áudio AAC e formato MP4.
- Os arquivos temporários ficam em `runtime/` e não são versionados.

## Formatos de saída

| Opção | Resolução |
| --- | --- |
| Quadrado | 1080 × 1080 |
| Vertical | 1080 × 1920 |
| Horizontal | 1920 × 1080 |

## Ajustar o visual

Há três estilos de esfera:

- **Fluido** (padrão): massa sólida e fosca com faixas onduladas, iluminada em 3D com [three.js](https://threejs.org) e gerada ao vivo pelo áudio.
- **Água**: fluido transparente que reflete e refrata as cores da paleta escolhida, com borda reflexiva, brilhos e cáusticas.
- **Partículas**: esfera de pontos com textura de ruído 3D, brilho de borda e espinhos que reagem ao áudio.

Fluido e Água são a mesma cena WebGL (`src/fluidOrbScene.js`): uma esfera de alta resolução deformada na GPU por um shader de vértice. Por isso o vídeo desses estilos é renderizado **no navegador**. O servidor analisa o áudio, o navegador desenha cada quadro na resolução final com a mesma cena da prévia (`src/exportFluidVideo.js`) e envia os quadros, e o servidor monta o MP4 com o FFmpeg. Mantenha a aba aberta enquanto o vídeo é gerado. O estilo Partículas continua sendo renderizado no servidor (`server/renderVideo.mjs`).

- Cores e aparência da interface: `src/styles.css`.
- Forma e movimento do Fluido e da Água: função `orbRadius` em `src/fluidOrbScene.js` (parâmetros da Água no bloco `#ifdef WATER`). Material, luzes e o shader de água (`WATER_FRAGMENT`) ficam no mesmo arquivo.
- Forma, densidade e ruído/"veias" das Partículas: `src/orbParticles.js` (`createOrbParticles`).
- Paletas de cores disponíveis na interface: `src/orbPalettes.js` (`ORB_PALETTES`, cores da luz para a sombra). A paleta escolhida vale para a prévia e para o vídeo.
- Desenho da prévia (canvas): `src/Orb.jsx` — `PARTICLE_COUNT` controla a densidade no navegador.
- Desenho do vídeo (SVG → PNG via sharp): `server/renderVideo.mjs` — `VIDEO_PARTICLE_COUNT` controla a densidade no vídeo exportado; valores maiores deixam a esfera mais densa mas aumentam o tempo de renderização de cada frame.
- Intensidade das reações ao áudio: `src/orbMath.js` (extração de bandas) e os parâmetros de ruído e dos espinhos em `src/orbParticles.js` (`SPIKE_COUNT`, `SPIKE_WIDTH` e a altura em `spikeLevels`).

## Solução de problemas

### A porta 5173 ou 3001 já está em uso

Encerre o processo que está usando a porta e execute `npm run dev` novamente.

### A mensagem informa que o FFmpeg não foi encontrado

Apague apenas a pasta `node_modules`, execute `npm install` novamente e reinicie a aplicação. O executável correto é instalado de acordo com Windows, macOS ou Linux.

### A prévia funciona, mas o vídeo não é gerado

Confira o terminal onde `npm run dev` está rodando. A mensagem apresentada ali costuma indicar se o arquivo não foi reconhecido ou se a instalação das dependências ficou incompleta.

### Limites do MVP

- O limite por arquivo é 100 MB.
- Os jobs existem somente enquanto o servidor está em execução.
- As renderizações são processadas uma por vez para evitar excesso de memória.
- O áudio enviado e o MP4 permanecem em `runtime/`; os frames intermediários são removidos automaticamente.

## Contribuindo

Contribuições são bem-vindas! Leia o [guia de contribuição](CONTRIBUTING.md), abra uma [issue](https://github.com/fabiofigueredo/voiceorb/issues) para relatar bugs ou sugerir ideias e rode `npm run check` antes de enviar um pull request. O histórico de versões está no [CHANGELOG](CHANGELOG.md).

## Licença

Distribuído sob a licença [MIT](LICENSE). © 2026 Fábio de Souza Figueredo.
