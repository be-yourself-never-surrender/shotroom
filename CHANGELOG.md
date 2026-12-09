# Changelog

All notable changes to **Shotroom** are documented in this file.

## [1.0.0] - Public Open-Source Release

### Studio & NLE Editor
- Dual-mode **Edit Monitor** (Program View with quick aspect-ratio switcher `16:9 / 9:16 / 1:1 / 2.39:1 / 4:3`, Before/After `V1/V2` compare, and TikTok/Shopee safe zones) and **Continuity Node Graph**.
- Calibrated **Cinema Hardware CSS Design System** (`src/styles/cinema-system.css`), ARRI-inspired blank Director's Viewfinder, and **WebGL2 GLSL 300 es** LUT color-grading shader (`src/shaders/cinemaGrade.frag.glsl`).
- **6-Track Resizable NLE Timeline**: `V2 Overlay`, `V1 Video` (filmstrip + direct drag-and-drop reorder + Razor Split `S` + real Dissolve/Fade transitions), `T1 Text` (CapCut Word-by-Word Karaoke), `A1 Voice` (real decoded waveforms + Live Mic Recorder + MP3/WAV upload), `A2 SFX`, and `A3 Music` (Auto Audio Ducking).
- **Keyframe Motion (`Start -> End`)** with Smooth/Punch/Linear easing and per-clip speed (`0.5x` - `2.0x`).
- **Box-Select + Right-Click AI Region Revision** on both Edit Monitor and Node Graph.

### Workflows & AI Orchestration
- **Clean Blank Startup**: Launches directly on an empty reel across Studio, Script, and UGC Affiliate with zero pre-loaded demo templates.
- **Multi-Project IndexedDB Library**: Save, switch, duplicate, and delete multiple films and UGC campaigns without overwriting previous work.
- **Unlimited-Duration Script Studio** and **Holistic World Analyzer** extracting Characters, Hero Props, and Rooms/Buildings Master Set Clean Plates.
- **9:16 UGC & Affiliate Studio**: `#product-hero` lock, 5 ad frameworks, 3 A/B hooks, and safe-zone previews.
- **Multi-AI Provider Hub + Custom API / 9router** across all 5 pipelines.

### Export, Mastering & Deployment
- Native browser **H.264 / AAC `.mp4`** encoder via WebCodecs + `mp4-muxer` with **720p**, **1080p**, and **4K** presets, embedded video audio passthrough, and `.webm` fallback.
- Polyglot self-hosting stack: standalone **Node.js** server (`server/index.mjs`), **PHP 8.2** cPanel/LiteSpeed relay (`deploy/cpanel/api/ai-proxy.php`), **Python 3** local ComfyUI/Ollama proxy (`server/proxy.py`), **FFmpeg** ProRes/HEVC mastering CLI (`scripts/shotroom_ffmpeg.py`), **Docker** (`Dockerfile`, `docker-compose.yml`), and GitHub Actions CI.
