# Shotroom

Open-source AI filmmaking and UGC affiliate video studio designed with a desktop-grade NLE workflow inspired by **CapCut, Adobe Premiere Pro, and DaVinci Resolve**.

Connect your own AI models (including **Custom API Keys / 9router** across all 5 pipelines) or run out of the box with built-in local cinema engines for unlimited-duration scripts, character & architectural set casting, 9:16 affiliate product videos, multi-track NLE editing, pixel-level AI region fixes, live mic voice-over recording, and native **MP4 (H.264 / AAC)** browser export.

---

### Pro NLE Edit Monitor & 6-Track Timeline

![Shotroom Edit Monitor and 6-Track NLE Timeline](./docs/studio-edit-monitor.png)

### Continuity Node Graph (Edit vs Node View)

![Shotroom Infinite Continuity Node Graph](./docs/studio-node-graph.png)

---

## Core Studio Capabilities

### 1. Pro NLE Video Editor (`Edit Monitor` + `Node Graph`)
- **Dual-Mode Workspace**: Open directly into the **Edit Monitor** (Program View with Quick Aspect Ratio switcher `16:9 / 9:16 / 1:1 / 2.39:1 / 4:3`, Before/After `V1/V2` wipe compare, and TikTok/Shopee 9:16 Safe Zones) or switch in one click to the **Node Graph** (visual continuity cables wiring characters, props, and sets to shots and take branches).
- **CapCut / DaVinci Left Icon Rail**: Dedicated panels for **Media Pool** (+ Batch AI Produce Queue), **Cast/Sets/Props**, **Audio (BGM + Foley SFX)**, **Text (5 Caption Styles + Word-by-Word Karaoke)**, **V2 Overlays (Stickers, Logos, Floating Products)**, and **FX (LUTs, Transitions, Motion)**.
- **6-Track Resizable NLE Timeline**:
  - `V2 Overlay`: Floating product cards, brand logos, and promo badges (draggable directly on the Edit Monitor and trimmable on the timeline without conflicting with AI Region Fix selection).
  - `V1 Video`: Multi-frame filmstrip clips with **direct drag-and-drop reordering**, right-edge duration trim, track lock, **Razor Split (`S`)**, and real **Dissolve** / **Fade Black** transitions.
  - `T1 Text`: Synchronized timed captions with optional **CapCut Word-by-Word Karaoke Highlight**.
  - `A1 Voice`: Voice-over clips with **real decoded AudioBuffer waveforms**, AI TTS, **Live Mic Recording**, and local MP3/WAV upload.
  - `A2 SFX`: Procedural cinema foley presets, AI SFX generation, and custom SFX upload.
  - `A3 Music`: Continuous background score (preset moods or custom MP3/WAV) with **Auto Audio Ducking** (automatically dips music volume while `A1 Voice` speaks in both live preview and exported video).
- **Keyframe Motion & Clip Speed**: Smooth `Start (0%) -> End (100%)` zoom/pan keyframe animation (`Smooth`, `Punch`, `Linear`) plus per-clip playback rate (`0.5x` to `2.0x`), frame stepping (`-1f / +1f`), playback speed cycling, and Stereo VU meter.
- **Resizable Panels & Multi-Project Library**: Drag splitters between Left Bin, Center Monitor, Right Inspector, and Timeline. Every film and UGC campaign is auto-saved independently in IndexedDB so creating or switching projects never overwrites earlier work.

### 2. Box-Select + Right-Click AI Region Revision
- Pause on any frame, drag a selection box over a face, hand, product detail, or background object, and **right-click inside the box** to direct AI (`Inpaint / Fix Image`, `Re-animate Video`, or `Comment Only`).
- Spawns versioned take branches (`V1 -> V2 -> V3`) with interactive split-screen Before/After comparison.

### 3. Unlimited-Duration Script Studio & Holistic World Casting
- Write, import, or AI-generate Fountain screenplays or plain prose stories for **any target video length** (30 seconds, 10 minutes, 30 minutes, 1 hour, or longer).
- **Holistic AI World Analyzer** extracts **Characters**, **Hero Props**, and **Rooms / Buildings / Locations** together.
- **Casting & Master Set Clean Plates**: Generate and approve consistent character sheets (`Photorealistic 35mm`, `Anime Film`, `3D CGI`, `Neo-Noir`, `Painterly`, `Comic`, or `Custom`) AND empty architectural set clean plates with spatial geography locks (`left/right window, door, furniture positions`) before producing shots.

### 4. UGC & Affiliate AI Video Studio (9:16 Vertical)
- Built specifically for TikTok Shop, Shopee Video, Instagram Reels, and YouTube Shorts creators.
- Upload a real product photo (`#product-hero` lock), pick a relatable creator persona, choose from 5 conversion frameworks (`PAS`, `Honest Review`, `Unboxing ASMR`, `3 Reasons`, `Before/After`), select from 3 A/B opening hooks, verify placement with social Safe-Zone overlays, and launch directly into the 9:16 NLE Editor pre-loaded with **CapCut Karaoke captions**, a **V2 CTA promo badge**, and **auto-ducked upbeat BGM**.

### 5. Native Browser MP4 (H.264 / AAC) & Production Exports
- **MP4 (H.264 / AAC)**: Fast, frame-accurate browser encoding via WebCodecs + `mp4-muxer` with **720p Fast**, **1080p Full HD**, and **4K Ultra** resolution presets (ready for TikTok, Shopee, Reels, iOS, and CapCut), mixing `V1` keyframes, `Dissolve` / `Fade Black` transitions, `V2` overlays, Karaoke captions, embedded video clip audio, `A1 Voice`, `A2 SFX`, and auto-ducked `A3 Music`.
- **Additional Formats**: `.webm` (VP9 / Opus) fallback, `.fountain` screenplay, `.srt` timecoded subtitles, printable Storyboard PDF sheets, and portable `.shotroom.json` project archives.

---

## Supported AI Pipelines (All Support Custom API Key + Base URL / 9router)

| Pipeline | Supported Providers |
| --- | --- |
| **Script & World Analysis** | **Custom API / 9router**, Google Gemini, OpenAI, Anthropic Claude, OpenRouter, Ollama (Local), Built-in Local Engine |
| **Image, Casting, Sets & Inpaint** | **Custom API / 9router**, Fal.ai (Flux Pro / Kontext / Inpainting), OpenAI (`gpt-image-1`, `dall-e-3`), Google Imagen / Gemini, Replicate, Stability AI, ComfyUI / Local Webhook, Built-in Renderer |
| **Image-to-Video & Direct Video** | **Custom API / 9router**, Kling AI, Runway (Gen-4 / Gen-3), Luma Ray 2, Google Veo, Fal.ai Video (Kling / Wan / Minimax), Built-in 24fps Motion Engine |
| **Voice Over (TTS + Mic)** | **Custom API / 9router**, ElevenLabs (Voice ID lock per character), OpenAI TTS, Google Gemini TTS, **Live Mic Recorder**, Local MP3/WAV Upload, Built-in Web Speech |
| **SFX & Foley** | **Custom API / 9router**, ElevenLabs Sound Effects, Fal.ai Audio (MMAudio / Stable Audio), Local MP3/WAV Upload, Built-in Web Audio Foley Synthesizer |

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Space` | Play / Pause timeline sequence |
| `S` | Razor Split active clip at playhead |
| `,` / `.` | Step Backward / Forward 1 frame |
| `Left` / `Right` | Jump to Previous / Next Shot |
| `Ctrl + K` | Open Quick Command Palette |
| `F` | Toggle Focus Monitor (hide left and right panels) |
| `V` / `B` / `H` | Select / Box-Select / Pan tools on Node Graph |
| `Right-Click` | Open AI Region Revision Popover inside box selection |
| `Ctrl + Z` / `Ctrl + Shift + Z` | Undo / Redo studio edits |

---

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
yarn typecheck # runs tsc --noEmit
yarn build     # runs tsc -b && vite build (code-split chunks)
yarn preview
```

## License

MIT License. See [LICENSE](./LICENSE).
