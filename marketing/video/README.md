# Jobpult Product Demo Video

Programmatic SaaS product launch video for **Jobpult**, built by combining **StageShow** device geometry & UI craft with **Remotion** frame-accurate rendering.

## Deliverables

- `STORYBOARD.md` — Complete scene-by-scene storyboard, timing, visual direction, and audio plan.
- `src/` — Modular Remotion + StageShow React source code:
  - `src/components/PhoneFrame.tsx` — Authentic iPhone 18 Pro superellipse bezel (`402 × 874` true points, Dynamic Island, iOS status bar, home indicator, Jobpult mobile PWA bottom tab bar, touch-ripple indicator).
  - `src/scenes/Scene1Intro.tsx` — Fragmented job search → Jobpult brand reveal.
  - `src/scenes/Scene2Discover.tsx` — Discover jobs + **Finnish not required** filter + Save.
  - `src/scenes/Scene3UploadCV.tsx` — Drag-and-drop PDF/DOCX CV upload + auto-filled review.
  - `src/scenes/Scene4MatchTailor.tsx` — Honest CV fit ring (88%), strengths/gaps, tailored PDF/DOCX.
  - `src/scenes/Scene5Tracker.tsx` — Application Tracker stage progression + cross-device sync.
  - `src/scenes/Scene6Outro.tsx` — Colour-block dashboard summary + Pult brand lockup CTA.
  - `src/JobpultDemo.tsx` — Master 52-second `TransitionSeries` composition supporting both 16:9 and 9:16.
- `scripts/generate_audio.py` — Zero-dependency Python stdlib synthesizer that generates `public/audio/soundtrack.wav` (ambient music bed + frame-synced UI SFX).
- `public/` — Self-hosted Jobpult fonts (`Bricolage Grotesque`, `Instrument Sans`, `Instrument Serif`), brand SVGs (`jobpult-mark.svg`, `pult-*.svg`), and generated soundtrack.
- `out/` — Final rendered videos:
  - `out/jobpult-demo-16x9.mp4` (`1920 × 1080`, 30 fps)
  - `out/jobpult-demo-9x16.mp4` (`1080 × 1920`, 30 fps)

## Regenerating the Videos (Isolated Container / VM)

Per the repository security policy (`AGENTS.md`), run Node/npm and Remotion inside an isolated container or dedicated VM rather than directly on a personal host machine:

```bash
cd marketing/video

# 1. Generate the ambient soundtrack + synced UI SFX (Python 3 stdlib only)
python3 scripts/generate_audio.py

# 2. Install Remotion dependencies
npm install

# 3. Preview interactively in Remotion Studio (optional)
npx remotion studio --no-open

# 4. Render 16:9 (1920x1080) and 9:16 (1080x1920) MP4s
npm run render:16x9
npm run render:9x16
```
