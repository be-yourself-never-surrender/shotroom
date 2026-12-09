<p align="center">
  <img src="./docs/brand/shotroom-hero.jpg" alt="Shotroom - Open-Source AI Film & NLE Studio" width="100%" />
</p>

<h1 align="center">Shotroom</h1>

<p align="center">
  <strong>Open-source AI filmmaking and 9:16 UGC video studio built like a real desktop NLE.</strong><br />
  Bring your own AI keys (or 9router), lock characters and sets across unlimited scenes, direct pixel-level region fixes with a right-click, edit on a 6-track timeline, and render native H.264/AAC MP4 directly in the browser.
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-E5A93B?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Stack-TypeScript%20%7C%20C%2B%2B17%20%7C%20Python%20%7C%20GLSL%20%7C%20CSS%20%7C%20PHP-181C24?style=flat-square" alt="Polyglot Stack" />
  <img src="https://img.shields.io/badge/Export-MP4%20H.264%2FAAC%20%2B%20ProRes-34B37E?style=flat-square" alt="Export Formats" />
  <img src="https://img.shields.io/badge/Deploy-Docker%20%7C%20Node%20%7C%20cPanel-58B8E8?style=flat-square" alt="Deployment Options" />
  <a href="./CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-Welcome-E5A93B?style=flat-square" alt="PRs Welcome" /></a>
</p>

<p align="center">
  <a href="#why-shotroom">Why Shotroom</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#studio-capabilities">Capabilities</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#ai-providers--9router">AI Providers</a> ·
  <a href="#self-hosting--deployment">Deployment</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

## Why Shotroom?

Most AI video tools work like slot machines: type one prompt, get one disconnected 5-second clip, lose your character's face on shot two, and switch to three other apps just to cut, caption, mix audio, and export.

**Shotroom combines the continuity discipline of a film studio with the speed of a CapCut / Premiere Pro / DaVinci Resolve timeline:**

| Workflow Step | Prompt-Only AI Generators | Shotroom Open-Source Studio |
| --- | --- | --- |
| **Starting State** | Locked vendor templates & credit paywalls | Clean blank reel, local-first IndexedDB Project Library, 100% BYOK |
| **Character & Room Continuity** | Face, wardrobe, and room drift every shot | Locked **Continuity Bible**: character sheets, hero props, and architectural set clean plates injected into every shot |
| **Fixing a Bad Detail** | Re-roll the whole clip and pray | **Drag a box -> Right-click** over the exact face, hand, or prop to inpaint or re-animate (`V1 -> V2` Before/After wipe) |
| **Editing & Audio Mix** | Export clips to another editor | Built-in **6-Track NLE** (`V2 Overlay`, `V1 Video`, `T1 Text`, `A1 Voice`, `A2 SFX`, `A3 Music` with Auto-Ducking & Live Mic VO) |
| **9:16 UGC & Affiliate Ads** | Generic prompts that morph the product | Dedicated **9:16 UGC Studio** with `#product-hero` lock, 5 ad frameworks, 3 A/B hooks, TikTok/Shopee Safe Zones & Karaoke captions |
| **Export & Mastering** | Watermarked cloud queue | Browser **H.264/AAC `.mp4`** (`720p / 1080p / 4K`), `.webm`, **CMX 3600 `.edl`** & **OpenTimelineIO `.otio`** for Resolve/Premiere, `.srt`, `.fountain`, plus Python **FFmpeg ProRes 422 HQ / DNxHR / HEVC 10-bit** CLI |

---

## Architecture

Shotroom is engineered as a **local-first, polyglot open-source studio** so your scripts, projects, and API keys never pass through a proprietary SaaS middleman.

```mermaid
flowchart LR
  A["Script Studio / 9:16 UGC Brief"] --> B["Holistic World Analyzer"]
  B --> C["Continuity Bible (Characters, Sets, Props)"]
  C --> D["Dual Studio: Edit Monitor & Node Graph"]
  D --> E["6-Track NLE Timeline (V2, V1, T1, A1, A2, A3)"]
  E --> F["Composite Engine (Canvas2D + GLSL LUT + OfflineAudioContext)"]
  F --> G["WebCodecs H.264/AAC MP4 (720p / 1080p / 4K)"]
  F --> H["Python FFmpeg CLI (ProRes 422 / HEVC 10-bit)"]
  D -. "Optional CORS Relay (/api/ai-proxy)" .-> I["Node.js / PHP 8.2 / Python Relay -> 9router & AI APIs"]
```

### Multi-Language Codebase Structure

| Layer | Language | Path | Purpose |
| --- | --- | --- | --- |
| **Studio Workbench UI** | TypeScript + React 18 | `src/` | Edit Monitor, WebGL2 Monitor Bridge, Rec.709 RGB Scope, Continuity Node Graph, 6-Track NLE, WebCodecs MP4 Muxer, CMX 3600 EDL |
| **Native Media & DSP Core** | C++17 (Zero-Dep) | `native/` (`color_science`, `audio_dsp`, `timeline_math`, `compositor`) | Compiled CLI & static library (`shotroom-core`): Adobe `.cube` 3D LUT tetrahedral engine, ACEScg/Filmic color math, ITU-R BS.1770-4 / EBU R128 LUFS metering, lookahead sidechain WAV ducker, YCbCr chroma-key compositor & SMPTE 29.97 drop-frame solver |
| **Python 3 Cinema Studio Engine** | Python 3 (Zero-Dep Stdlib) | `engine/` (`shotroom_server`, `comfyui_compiler`, `continuity_auditor`, `subtitle_engine`, `ai_router`, `ugc_campaign`, `fountain_parser`, `mastering`) | Local studio server, ComfyUI Flux/IP-Adapter/Inpaint/Wan2.1 graph compiler, quantitative Continuity QC auditor, CapCut/TikTok `.ass` karaoke subtitles, headless 9:16 UGC batch compiler, CMX 3600 `.edl` / OpenTimelineIO `.otio` / FCPXML 1.10 interchange, and FFmpeg ProRes / DNxHR / HEVC / `-14 LUFS` mastering |
| **GPU Color & Optics Shaders** | GLSL 300 es | `src/shaders/` (7 fragment shaders) | Real-time LUT grading, 35mm Kodak Vision3 halation/bloom, anamorphic streak & lens optics, YCbCr chroma-key despill, GPU transitions, Rec.709 waveform & CbCr vectorscope |
| **Cinema Hardware CSS System** | Modular CSS | `src/styles/` (6 stylesheets) | Calibrated dark-room luminance tokens, ARRI viewfinder reticles, recessed SMPTE timecode wells, 6-track NLE rails, scope bezels & dialog styling |
| **Standalone Node Production Server** | JavaScript (Node ESM) | `server/index.mjs`, `server/server.test.mjs` | Zero-dependency static SPA host + SSRF-hardened `/api/ai-proxy` & `/api/health` with `node:test` integration suite |
| **Shared-Hosting PHP API** | PHP 8.2 | `deploy/cpanel/api/` (`ai-proxy.php`, `health.php`) | Drop-in cPanel / Apache / LiteSpeed `/api/ai-proxy` & `/api/health` with cURL binary base64 & SSRF protection |
| **Build, Container & CI** | CMake, Makefile, Bash, Dockerfile, YAML | `native/CMakeLists.txt`, `scripts/deploy-cpanel.sh`, `Dockerfile`, `.github/workflows/ci.yml` | Cross-platform C++17 build, one-command Docker self-hosting, cPanel deploy & 6-language CI verification |

---

## Studio Capabilities

### 1. Pro NLE Editor (`Edit Monitor` + `Node Graph`)
- **Real-Time WebGL2 GPU Grading Monitor & Rec.709 Color Scope**: Live `GLSL 300 es` shader grading (`Kodak 2383`, `Neo-Noir`, `Bleach Bypass`, `Golden Hour`, `Mono 35mm`, exposure, contrast, temperature, optical vignette, 35mm grain) toggleable right in the Monitor HUD (`GPU GLSL` / `CSS 2D`), paired with a live **256-bin RGB / Luma / RGB Parade Histogram Scope** showing Mean IRE, Peak IRE, and Highlight Clipping % in the Grade Inspector.
- **Dual-Mode Workflow & Frame-Accurate Video Sync**: Work inside the calibrated **Edit Monitor** (with quick aspect-ratio switching `16:9 / 9:16 / 1:1 / 2.39:1 / 4:3`, playhead-locked `<video>` scrubbing, Before/After `V1/V2` wipe compare, and TikTok/Shopee safe zones) or switch in one click to the **Continuity Node Graph** to wire characters, props, and sets onto shots visually.
- **6-Track Resizable NLE Timeline**:
  - `V2 Overlay`: Floating product packshots, brand PNG logos, and promo callout badges (draggable directly on the Edit Monitor without interfering with AI Region Fix selection).
  - `V1 Video`: Filmstrip clips with **direct drag-and-drop reordering**, right-edge duration trim, track lock, **Razor Split (`S`)**, and real **Dissolve** crossfade / **Fade Black** transitions.
  - `T1 Text`: 5 caption templates including **CapCut Word-by-Word Karaoke Highlight** with customizable highlight color, size, and position.
  - `A1 Voice`: AI TTS voices, **Live Microphone Voice-Over Recording**, and local MP3/WAV dubbing upload with **real decoded AudioBuffer waveforms**.
  - `A2 SFX`: Built-in procedural cinema foley presets, AI SFX generation, and custom SFX uploads.
  - `A3 Music`: Continuous background score (built-in mood presets or custom MP3/WAV) with **Auto Audio Ducking** that smoothly lowers music whenever `A1 Voice` speaks in both live preview and exported renders.
- **Keyframe Motion & Calibrated Audio Metering**: `Start (0%) -> End (100%)` zoom/pan keyframing (`Smooth`, `Punch`, `Linear`), per-clip speed (`0.5x` to `2.0x`), frame stepping (`-1f / +1f`), real Web Audio `AnalyserNode` stereo RMS VU meter, and draggable panel splitters.

### 2. Box-Select + Right-Click AI Region Revision
- Pause on any frame, drag a box around a face, hand, product label, or background artifact, and **right-click inside the box** to issue a targeted AI directive (`Inpaint / Fix Image`, `Re-animate Video`, or `Comment Only`).
- Every revision creates a non-destructive take (`V1 -> V2 -> V3`) wired in the Node Graph and inspectable via split-screen compare.

### 3. Unlimited-Duration Scripts & Holistic World Casting
- Write, import (`.txt` / `.fountain`), or AI-generate screenplays for **any duration** (30 seconds, 10 minutes, 30 minutes, 1 hour, or longer).
- **Holistic World Analyzer** scans scripts to extract **Characters**, **Hero Props**, and **Rooms / Buildings / Sets** simultaneously.
- **Casting & Master Set Clean Plates**: Generate and approve consistent character sheets (`Photorealistic 35mm`, `Anime`, `3D Stylized`, `Neo-Noir`, `Painterly`, `Comic`, or `Custom`) alongside empty architectural set plates with spatial geography locks before producing video shots.

### 4. Dedicated 9:16 UGC & Affiliate Video Studio
- Upload a real product photo (`#product-hero` no-morph lock), pick a creator persona, choose from 5 high-converting ad frameworks (`PAS`, `Honest Review`, `Unboxing ASMR`, `3 Reasons`, `Before/After`), select from 3 A/B opening hooks, verify placement with TikTok/Shopee Safe-Zone overlays, and launch straight into a 9:16 NLE timeline pre-configured with **Karaoke captions**, a **V2 CTA badge**, and **auto-ducked music**.

### 5. Multi-Project Library & Broadcast Exports
- Every film and UGC campaign auto-saves independently inside browser IndexedDB (`Shotroom -> Project Library`) so creating or switching projects never overwrites prior work.
- Export native **`.mp4` (H.264 / AAC)** directly in browser at **720p Fast**, **1080p Full HD**, or **4K Ultra** (mixing `V1` keyframes, `Dissolve` transitions, `V2` overlays, Karaoke captions, embedded video clip audio, `A1 Voice`, `A2 SFX`, and auto-ducked `A3 Music`), plus `.webm`, `.fountain`, `.srt`, printable Storyboards, and portable `.shotroom.json` archives.

---

## Quick Start

### Option 1: Local Development

```bash
git clone https://github.com/be-yourself-never-surrender/shotroom.git
cd shotroom
yarn install   # or: npm install
yarn dev       # opens http://localhost:5173
```

### Option 2: Production Build & Standalone Node Server

```bash
yarn build
yarn start     # serves dist/ + /api/ai-proxy on http://localhost:4173
```

### Option 3: Docker (One-Command Self-Hosting)

```bash
docker compose up -d --build
# Open http://localhost:4173
```

### Option 4: cPanel / Apache / LiteSpeed Shared Hosting (PHP 8.2)

1. Run `yarn build` locally.
2. Upload the contents of `dist/` into your domain/subdomain webroot.
3. Copy `deploy/cpanel/api/ai-proxy.php` to `<webroot>/api/ai-proxy.php` and `deploy/cpanel/.htaccess` to `<webroot>/.htaccess`.
4. All static assets, SPA routing, and `/api/ai-proxy` CORS relays work immediately with zero background Node processes.

### Option 5: Python 3 Studio Engine, Resolve EDL/OTIO & Broadcast FFmpeg Mastering

```bash
# Run the zero-dependency Python 3 local studio server (dist/ + /api/ai-proxy + disk project store + /api/export/edl + /api/export/otio)
yarn engine:py   # or: python3 -m engine.shotroom_server

# Convert any .shotroom.json project directly into DaVinci Resolve / Premiere CMX 3600 .edl and OpenTimelineIO .otio
python3 -m engine.fountain_parser my-film.shotroom.json --edl my-film.edl --otio my-film.otio

# Transcode browser-exported MP4 into Apple ProRes 422 HQ (10-bit 4:2:2) or 9:16 TikTok/Shopee -14 LUFS master
python3 scripts/shotroom_ffmpeg.py my-film.mp4 --profile prores-422-hq
python3 scripts/shotroom_ffmpeg.py ugc-ad.mp4 --profile tiktok-9x16
python3 scripts/shotroom_ffmpeg.py my-film.mp4 --profile contact-sheet
```

### Option 6: Build & Run the Native C++17 Media Core (`shotroom-core`)

```bash
# Build native CLI + run 23 C++17 DSP/Color/SMPTE unit tests (GCC / Clang / CMake)
make -C native all
make -C native test

# Generate an Adobe .cube 3D film-stock LUT or inspect EBU R128 LUFS of a WAV master
./native/build/shotroom-core lut-gen kodak-2383 33 > kodak_2383.cube
./native/build/shotroom-core wav-lufs voiceover.wav
./native/build/shotroom-core timecode 1800 29.97
```

### Automated Verification & Test Suites

Shotroom ships with automated test coverage across TypeScript, C++17, Python, Node.js, GLSL, and PHP:

```bash
yarn typecheck          # Strict TypeScript compilation check
yarn test               # Vitest suite (NLE keyframes, karaoke, audio ducking, continuity compiler, EDL, 7 GLSL shaders)
make -C native test     # Native C++17 tests (3D .cube LUTs, ACEScg, BS.1770 LUFS, sidechain ducker, chroma-key, 29.97 DF)
yarn test:server        # Node.js built-in test runner (HTTP server routes + SSRF metadata/loopback guard)
yarn test:python        # Python unittest suite (ComfyUI compiler, Continuity QC, ASS karaoke, FCPXML/EDL/OTIO, UGC batch)
```

---

## AI Providers & 9router

Shotroom is **100% Bring-Your-Own-Key (BYOK)**. Every pipeline supports **Custom API Key + Custom Base URL** (including one-click **9router** / OpenAI-compatible gateway configuration). API keys are stored only in your browser's `localStorage` and never sent to any third-party analytics or SaaS server.

| Pipeline | Supported Providers |
| --- | --- |
| **Script & World Analysis** | **Custom API / 9router**, Google Gemini, OpenAI, Anthropic Claude, OpenRouter, Ollama (Local) |
| **Image, Casting, Sets & Inpaint** | **Custom API / 9router**, Fal.ai (Flux Pro / Kontext / Inpainting), OpenAI (`gpt-image-1`, `dall-e-3`), Google Imagen / Gemini, Replicate, Stability AI, ComfyUI |
| **Image-to-Video & Direct Video** | **Custom API / 9router**, Kling AI, Runway (Gen-4 / Gen-3), Luma Ray 2, Google Veo, Fal.ai Video (Kling / Wan / Minimax) |
| **Voice Over (TTS + Mic)** | **Custom API / 9router**, ElevenLabs (Voice ID lock per character), OpenAI TTS, Google Gemini TTS, **Live Mic Recorder**, Local MP3/WAV Upload |
| **SFX & Foley** | **Custom API / 9router**, ElevenLabs Sound Effects, Fal.ai Audio (MMAudio / Stable Audio), Local MP3/WAV Upload, Web Audio Foley Synth |

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Play / Pause timeline sequence |
| `S` | Razor Split active clip at playhead |
| `,` / `.` | Step Backward / Forward 1 frame |
| `Left` / `Right` | Jump to Previous / Next clip |
| `Ctrl + K` | Open Quick Command Palette |
| `F` | Toggle Focus Monitor (hide left and right panels) |
| `V` / `B` / `H` | Select / Box-Select / Pan tools on Node Graph |
| `Right-Click` | Open AI Region Revision Popover inside box selection |
| `Ctrl + Z` / `Ctrl + Shift + Z` | Undo / Redo studio edits |

---

## Roadmap

- [x] Real-time WebGL2 GPU GLSL 300 es Monitor preview toggle alongside Canvas2D compositing
- [x] Live Rec.709 RGB / Luma / Parade Color Scope & real Web Audio `AnalyserNode` Stereo VU Meter
- [x] CMX 3600 `.edl` & OpenTimelineIO `.otio` timeline export for DaVinci Resolve / Premiere Pro
- [ ] Interactive multi-track `V3` PiP green-screen UI wired to `src/shaders/chromaKey.frag.glsl`
- [ ] Collaborative project sync via CRDT / optional self-hosted storage backend
- [ ] Visual ComfyUI workflow graph node editor for local GPU farms
- [ ] Automated lip-sync model integration for talking-head UGC creators

---

## Security & Privacy

- **Zero Telemetry**: Shotroom sends no tracking beacons or usage analytics.
- **Local-First Projects**: All projects, uploads, and mic recordings stay in your local browser IndexedDB until you export them.
- **SSRF-Protected Proxy**: Both `server/index.mjs` and `deploy/cpanel/api/ai-proxy.php` block loopback and cloud metadata IP ranges by default on shared deployments. See [SECURITY.md](./SECURITY.md) for details.

---

## Contributing

Contributions, bug reports, shaders, AI provider adapters, and UI craft improvements are warmly welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) before opening a pull request.

## License

Released under the [MIT License](./LICENSE).
