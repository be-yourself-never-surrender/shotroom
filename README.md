# Shotroom

Open-source AI filmmaking studio built for directors, editors, and visual storytellers. Connect multiple AI models for scripts, stills, image-to-video, direct video, voice-over, and foley SFX inside a unified node-graph canvas, frame editor, continuity engine, and multi-track playback timeline.

## Why Shotroom

Most AI video generators scatter your work across disconnected prompt boxes where characters change faces every shot and small flaws force full regenerations. Shotroom treats AI filmmaking like a real cutting room:

- **Infinite Node-Graph Film Canvas**: Organize your entire film visually on a dark zoomable canvas. Continuity Reference nodes (characters, props, sets) wire directly into scene columns and horizontal take branches (`V1 -> V2 -> V3`) with live Bezier dependency cables.
- **Box-Select + Right-Click AI Region Revision**: Drag a selection box directly over any area on the Node Canvas or inside the pixel-level Frame Editor, then right-click inside the box to open an AI direction comment popover. Shotroom generates an inpaint mask + Continuity Bible payload, produces a new take revision, and lets you inspect Before/After with a split wipe slider.
- **Continuity Bible (World Lock)**: Lock Character Visual DNA, Turnaround Reference Sheets, Locked Seeds, Voice Profiles, Props, Locations, and Camera/Lens Look Guardrails so every connected AI provider keeps characters, outfits, lighting, and voices consistent across shots.
- **Dual-Mode Script Workspace**: Draft a complete Fountain screenplay with AI (Gemini, OpenAI, Claude, OpenRouter, Ollama, or built-in offline engine), or write and import your own `.fountain` / `.txt` script and break it down automatically into Continuity Bible entities and timeline shots.
- **Multi-Track Playback & Pause-to-Fix Timeline**: Watch your assembled film directly below the canvas with synchronized camera motion, voice-over, procedural/AI foley SFX, and subtitles. Hit Pause at any moment to freeze that exact frame, box an imperfect area, and dispatch an AI fix.
- **Multi-AI Provider Hub (BYOK + Local Models)**: Mix and match providers per pipeline stage. All API keys stay strictly inside your browser storage, with a built-in local Vite CORS relay (`/api/ai-proxy`) for local development.
- **Works Out of the Box (Zero Keys Required)**: Includes a built-in local continuity-aware cinema renderer, localized region-edit previewer, Web Audio foley synthesizer, Web Speech voice auditioning, and a preloaded 6-shot demo short film (`RAIN AT STATION NINE`).
- **Real Client-Side Exports**: Render playable `.webm` video directly in the browser (with color grading, LUTs, transitions, camera motion, and optional burned-in captions), plus `.fountain` screenplays, `.srt` subtitles, printable Storyboard PDF sheets, and portable `.shotroom.json` project archives.

## Supported AI Pipelines

| Pipeline | Supported Providers |
| --- | --- |
| **Script / LLM** | Google Gemini, OpenAI, Anthropic Claude, OpenRouter, Ollama (Local), Custom OpenAI-Compatible, Built-in Local Engine |
| **Image & Region Inpaint** | Fal.ai (Flux Pro / Kontext / Inpainting), OpenAI (`gpt-image-1`, `dall-e-3`), Google Imagen / Gemini, Replicate, Stability AI, ComfyUI / Local Webhook, Built-in Cinematic Renderer |
| **Image-to-Video & Direct Video** | Kling AI, Runway (Gen-4 / Gen-3), Luma Ray 2, Google Veo, Fal.ai Video (Kling / Wan / Minimax), Custom Video Webhook, Built-in 24fps Camera Choreography |
| **Voice Over (TTS)** | ElevenLabs (Voice ID lock per character), OpenAI TTS, Google Gemini TTS, Custom TTS (Kokoro / XTTS), Built-in Web Speech Studio |
| **SFX & Foley** | ElevenLabs Sound Effects, Fal.ai Audio (MMAudio / Stable Audio), Custom SFX Webhook, Built-in Web Audio Cinema Foley Synthesizer |

## Quick Start

```bash
git clone https://github.com/<your-username>/shotroom.git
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

## Workflow Guide

1. **Explore the Node Canvas**: Drag nodes to organize scenes, zoom out to view the entire production graph, or drag a wire from any Character / Prop / Location Reference node port onto a Shot node to lock continuity.
2. **Box & Right-Click to Fix with AI**:
   - On the **Node Canvas**, activate `Box to Fix (B)` (or hold `Shift` and drag) over shots, then right-click inside the box to direct AI across those shots.
   - Double-click any shot node to enter **Frame Editor**, drag a box over a specific visual detail (face, hand, signage, lighting), right-click inside the box, write your revision note, and apply. Use **Compare V1/V2** to wipe before/after.
3. **Play & Review**: Press `Space` or click **Play** below the canvas to preview the sequence with VO, SFX, and camera choreography. Click **Pause & Fix** anytime to jump straight into fixing the active frame.
4. **Connect Your Own AI Keys**: Open the **AI Providers** tab to paste your own API keys (saved locally in browser storage) or point to local Ollama / ComfyUI servers.
5. **Export**: Click **Export** in the top bar to render `.webm` video, export `.fountain` / `.srt` / Storyboard Print PDF, or save `.shotroom.json`.

## Tech Stack

- React 18 + TypeScript
- Vite 6 (with local `/api/ai-proxy` dev middleware for CORS-restricted APIs)
- Tailwind CSS 3
- HTML5 Canvas, Web Audio API, MediaRecorder API, IndexedDB

## License

MIT License. See [LICENSE](./LICENSE).
