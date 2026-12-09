# Contributing to Shotroom

Thank you for your interest in contributing to **Shotroom**! We welcome pull requests covering UI/UX craft, WebGL2/GLSL shaders, NLE timeline tools, AI provider adapters, export reliability, and documentation.

## Development Setup

```bash
git clone https://github.com/be-yourself-never-surrender/shotroom.git
cd shotroom
yarn install
yarn dev
```

Before opening a Pull Request, please verify all checks pass locally:

```bash
yarn typecheck
yarn build
node --check server/index.mjs
python3 -m py_compile server/proxy.py scripts/shotroom_ffmpeg.py
```

## Design & Craft Standards

Shotroom is built to feel like a calm, calibrated desktop cinema instrument (inspired by DaVinci Resolve, ARRI camera telemetry, and Premiere Pro), not a generic AI dashboard:

1. **Calibrated Neutral Surfaces**: Keep UI surfaces strictly neutral dark charcoal (`#07080A` to `#171B24`) so color-graded footage and LUTs are never visually distorted by loud purple/blue chrome.
2. **Functional Color Only**: Reserve tungsten amber (`#E5A93B`) for primary focus/playhead, crimson (`#E5484D`) for region masks and recording states, and emerald (`#34B37E`) for continuity locks and active BGM/audio status.
3. **Zero Workflow Ambiguity**: Every monitor and timeline control must maintain 100% parity between live Edit Monitor preview and `.mp4`/`.webm` export (`src/lib/nleEngine.ts` + `src/lib/exporter.ts`).
4. **Clean Startup**: Never ship hardcoded demo templates or fake filler projects by default. Keep initial states blank and ready for immediate production.

## Pull Request Process

1. Fork the repository and create a focused feature branch (`git checkout -b feat/your-feature`).
2. Keep commits concise and descriptive.
3. Include screenshots or short screen recordings for UI changes.
4. Ensure GitHub Actions CI passes cleanly.
