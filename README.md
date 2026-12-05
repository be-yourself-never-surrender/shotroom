# Shotroom

Open-source AI filmmaking and UGC affiliate video studio built for directors, editors, and creators. Connect multiple AI models (including **Custom API Keys / 9router** across every pipeline) for unlimited-duration scripts, holistic AI world & character casting, 9:16 affiliate product videos, stills, image-to-video, direct video, voice-over, and foley SFX inside an infinite node-graph canvas, frame editor, continuity bible, and multi-track playback timeline.

## End-to-End Studio Workflows

1. **AI Providers (Custom API Key & 9router Ready)**: Connect your own keys per pipeline or use the one-click **9router / Custom OpenAI-Compatible Gateway** setup across all 5 pipelines (Script, Image/Casting, Video, Voice, SFX). Works out of the box with built-in local engines even without keys.
2. **Script Workspace (Unlimited Duration + Multi-Format Parser)**: Generate a structured Fountain screenplay or paste/import your own script or plain story prose for **any video length with zero cap** (30 seconds, 10 minutes, 30 minutes, 1 hour, 2+ hours). Plain prose paragraphs are automatically segmented into varied cinematic shots.
3. **Holistic World Analysis & Character Casting**: AI scans your script to extract **Characters, Hero Props, and Locations/Sets** simultaneously. Generate reference portraits in your chosen visual style (`Photorealistic 35mm`, `Anime Film`, `3D Stylized CGI`, `Neo-Noir`, `Painterly / Ghibli Watercolor`, `Graphic Novel / Comic`, or `Custom`), iterate looks (`V1 -> V2 -> V3`), and lock the cast. Wardrobe and art-style choices propagate automatically into every downstream shot.
4. **UGC & Affiliate AI Video Studio (9:16 Vertical)**: Dedicated workflow for TikTok Shop, Shopee Video, Instagram Reels, and YouTube Shorts affiliates. Upload a real product photo (`#product-hero` no-morph lock), pick a relatable creator persona, choose from 5 conversion frameworks (`PAS`, `Honest Skeptic Review`, `Unboxing + First Impression`, `3 Reasons Viral`, `Before/After Demo`), pick from 3 A/B opening hooks, verify placement with **TikTok/Shopee UI Safe-Zone overlays**, and launch straight into the 9:16 Studio.
5. **Infinite Node-Graph Canvas, Focus Mode & Batch AI Queue**: Full-bleed dark canvas with floating glass HUD, scene column headers, `Ctrl+K` Command Palette, `F` Focus Canvas mode, and a **Batch AI Production Queue** to render all keyframes, animate all Img2Vid shots, or synthesize all dialogue voices sequentially with `N-1 -> N` 180-degree sequence continuity.
6. **Box-Select + Right-Click AI Region Revision**: Drag a box on the Node Canvas or inside the pixel-level Frame Editor, then right-click inside the box to open an AI direction comment popover (`Inpaint / Fix Image`, `Re-animate Video`, or `Comment Only`) with Before/After `V1/V2` wipe comparison.
7. **Synchronized Audio + Video Exports**: Render playable `.webm` video (supporting both image keyframes and video clips **with mixed Voice-Over + Foley SFX audio tracks**, LUT color grading, transitions, and optional burned-in captions), plus `.fountain` screenplays, `.srt` subtitles, printable Storyboard PDF sheets, and `.shotroom.json` archives.

## Supported AI Pipelines (All Support Custom API Key + Base URL)

| Pipeline | Supported Providers |
| --- | --- |
| **Script & World Analysis** | **Custom API / 9router**, Google Gemini, OpenAI, Anthropic Claude, OpenRouter, Ollama (Local), Built-in Local Engine |
| **Image, Casting & Region Inpaint** | **Custom API / 9router**, Fal.ai (Flux Pro / Kontext / Inpainting), OpenAI (`gpt-image-1`, `dall-e-3`), Google Imagen / Gemini, Replicate, Stability AI, ComfyUI / Local Webhook, Built-in Renderer |
| **Image-to-Video & Direct Video** | **Custom API / 9router**, Kling AI, Runway (Gen-4 / Gen-3), Luma Ray 2, Google Veo, Fal.ai Video (Kling / Wan / Minimax), Built-in 24fps Camera Choreography |
| **Voice Over (TTS)** | **Custom API / 9router**, ElevenLabs (Voice ID lock per character), OpenAI TTS, Google Gemini TTS, Built-in Web Speech Studio |
| **SFX & Foley** | **Custom API / 9router**, ElevenLabs Sound Effects, Fal.ai Audio (MMAudio / Stable Audio), Built-in Web Audio Foley Synthesizer |

## Quick Start

```bash
git clone https://github.com/be-yourself-never-surrender/shotroom.git
cd shotroom
yarn install   # or: npm install
yarn dev       # or: npm run dev
```

Open `http://localhost:5173` in your browser.

## Production Build

```bash
yarn build     # runs tsc -b && vite build (code-split chunks)
yarn preview
```

## License

MIT License. See [LICENSE](./LICENSE).
