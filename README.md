# Shotroom

Open-source AI filmmaking studio built for directors, editors, and visual storytellers. Connect multiple AI models (including **Custom API Keys / 9router** across every pipeline) for unlimited-duration scripts, AI character casting and look review, stills, image-to-video, direct video, voice-over, and foley SFX inside an infinite node-graph canvas, frame editor, continuity bible, and multi-track playback timeline.

## Filmmaking Pipeline

1. **AI Providers (Custom API Key & 9router Ready)**: Connect your own keys per pipeline or use the one-click **9router / Custom OpenAI-Compatible Gateway** setup across all 5 pipelines (Script, Image/Casting, Video, Voice, SFX). Works out of the box with built-in local engines even without keys.
2. **Script Workspace (Unlimited Target Video Duration)**: Generate a structured Fountain screenplay or import your own `.fountain` / `.txt` script for **any video length with zero cap** (30 seconds, 10 minutes, 30 minutes, 1 hour, 2+ hours).
3. **Character Casting & Look Review**: AI reads your screenplay, extracts every character with visual cues and line counts, and generates reference portraits in your chosen visual style (`Photorealistic 35mm`, `Anime Film`, `3D Stylized CGI`, `Neo-Noir`, `Painterly / Ghibli Watercolor`, `Graphic Novel / Comic`, or `Custom`). Review each character, type revision notes to iterate their portrait (`V1 -> V2 -> V3`), upload custom references, and approve the final cast.
4. **Studio Production (Infinite Node-Graph Canvas + Frame Editor)**: Lock your approved characters into the Continuity Bible and automatically build your film's production graph. Every approved character's reference node wires directly via Bezier curves into every shot where they appear in the script.
5. **Box-Select + Right-Click AI Region Revision**: Drag a box on the Node Canvas or inside the pixel-level Frame Editor, then right-click inside the box to open an AI direction comment popover. Shotroom generates an inpaint mask + Continuity Bible payload, produces a new take revision, and lets you inspect Before/After with a split wipe slider.
6. **Multi-Track Playback & Pause-to-Fix Timeline**: Watch your assembled film directly below the canvas with synchronized camera motion, voice-over, procedural/AI foley SFX, and subtitles. Click **Pause & Fix** at any moment to freeze that frame and box-fix any visual detail.
7. **Real Client-Side Exports**: Render playable `.webm` video directly in the browser (with color grading, LUTs, transitions, camera motion, and optional burned-in captions), plus `.fountain` screenplays, `.srt` subtitles, printable Storyboard PDF sheets, and portable `.shotroom.json` project archives.

## Supported AI Pipelines (All Support Custom API Key + Base URL)

| Pipeline | Supported Providers |
| --- | --- |
| **Script & Character Extraction** | **Custom API / 9router**, Google Gemini, OpenAI, Anthropic Claude, OpenRouter, Ollama (Local), Built-in Local Engine |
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
yarn build     # runs tsc -b && vite build
yarn preview
```

## Tech Stack

- React 18 + TypeScript
- Vite 6 (with local `/api/ai-proxy` dev middleware supporting custom HTTPS gateways like 9router)
- Tailwind CSS 3
- HTML5 Canvas, Web Audio API, MediaRecorder API, IndexedDB

## License

MIT License. See [LICENSE](./LICENSE).
