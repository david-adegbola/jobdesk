# Jobpult Product Demo Video — Storyboard & Production Plan

## 1. Production Overview

- **Product:** Jobpult — mobile-first job search and career management platform for students, graduates, and early-career job seekers in Finland.
- **Core Value Proposition:** *"Your future, one desk at a time."* — brings job discovery (with verified Finnish language checks), CV upload/management, grounded CV matching & tailoring, and application tracking into one calm workspace.
- **Duration:** ~52 seconds (1,560 frames at 30 fps; 6 scenes with 15-frame smooth transitions).
- **Formats:**
  - **Primary (16:9):** `1920 × 1080`, 30 fps (`out/jobpult-demo-16x9.mp4`)
  - **Social (9:16):** `1080 × 1920`, 30 fps (`out/jobpult-demo-9x16.mp4`)
- **Production Stack:**
  - **StageShow design language & device geometry:** Real iPhone 18 Pro superellipse bezel (`402 × 874` true points, Dynamic Island, iOS status bar, home indicator), touch ripple cursor (never a desktop arrow on a phone), disciplined restraint, and deliberate framing.
  - **Remotion (`remotion` + `@remotion/transitions`):** Frame-accurate React video rendering at 30 fps with spring physics, typography safe zones, and deterministic 16:9 + 9:16 multi-format layouts.
  - **Brand Assets & Typography:** Real self-hosted Jobpult fonts (`Bricolage Grotesque`, `Instrument Sans`, `Instrument Serif`), real `jobpult-mark.svg`, and Pult mascot poses (`pult-wave.svg`, `pult-cv.svg`, `pult-yay.svg`).
  - **Audio:** Custom synthesized ambient music bed + frame-synced UI micro-SFX generated via `scripts/generate_audio.py` (zero copyright restrictions, pure Python stdlib).

---

## 2. Visual Direction & Brand Tokens

| Token | Value | Role |
|---|---|---|
| `--paper-50` | `#FBF7EF` | Warm paper canvas ground |
| `--white` | `#FFFFFF` | Clean elevated UI cards |
| `--ink-900` | `#16140F` | Primary crisp typography & strong borders |
| `--green-900` | `#0E4D3A` | Primary action & active filter state |
| `--green-500` | `#3FB56B` | Botanical accent & high fit score ring |
| `--cobalt-600` | `#2340D8` | Applied stage & hero brief block |
| `--coral-500` | `#FF6B4A` | High-energy accent & deadline urgency |
| `--butter-300` | `#FFE28A` | Interview stage & warm highlight |
| `--lilac-300` | `#CBB8F0` | Tailored AI badge & subtle accent |

---

## 3. Scene-by-Scene Storyboard

### Scene 1 — The Fragmented Problem & Brand Reveal
- **Duration:** `0:00 – 0:07` (210 frames)
- **Narrative Purpose:** Establish the pain of fragmented job searching (scattered tabs, multiple CV files, manual spreadsheets) and introduce Jobpult as one calm workspace.
- **Visual Composition:** Three tilted floating clutter cards (`14 open job tabs`, `CV_final_v3_edit.pdf`, `applications_2026.xlsx`) drift outward and fade as Jobpult's wordmark (`jobpult-mark.svg`), Pult waving (`pult-wave.svg`), and headline settle center-stage on warm paper `#FBF7EF`.
- **Camera & Motion:** Gentle spring scale-in (0.94 → 1.0), clutter cards slide away with staggered opacity dissolve.
- **Text Overlays:**
  - Beat 1: *"Job searching shouldn't live across ten tabs."*
  - Beat 2: *"Meet Jobpult — one calm desk."*
- **Sound Design:** Soft ambient pad fade-in + subtle paper-sweep whoosh at the reveal (frame 95).

### Scene 2 — Discover & Finnish Language Check
- **Duration:** `0:07 – 0:16` (270 frames)
- **Narrative Purpose:** Show effortless job discovery in Finland with Jobpult's signature **Finnish not required** filter and verified quote badge, plus one-tap saving.
- **Screen Demonstrated:** Mobile PWA **Discover** (`#/jobs`) inside the `PhoneFrame` with authentic bottom navigation bar.
- **Visual Composition:**
  - *16:9:* Left side carries clean editorial copy (*"Find roles you can actually apply to"* + subtitle); right side showcases the iPhone 18 Pro tilted subtly at `-2°` with soft studio shadow.
  - *9:16:* Headline centered in the top safe zone; iPhone centered below filling 72% width.
- **Choreography & Motion:**
  - Frame 45: Touch ripple taps **Finnish not required** toggle chip → chip snaps to `#0E4D3A` forest green.
  - Frame 75: Non-matching listing smoothly collapses out; matching listings slide up (*Junior Data Analyst · Nordic Analytics Oy*, *Software Trainee · Polar Systems*).
  - Frame 155: Touch ripple taps **Save** → button morphs to **Saved ✓** (`#D8F0DF`) and a confirmation toast rises at the bottom of the screen.
- **Sound Design:** Soft tap click (frame 45), crisp filter pop (frame 75), warm save confirmation chime (frame 155).

### Scene 3 — Upload or Create Your CV
- **Duration:** `0:16 – 0:25` (270 frames)
- **Narrative Purpose:** Demonstrate dragging/uploading an existing PDF or DOCX CV and having Jobpult automatically extract structured fields for review before saving.
- **Screen Demonstrated:** Mobile PWA **My CV** (`#/cvs`) with the **Upload existing CV** dropzone and pre-filled CV builder fields.
- **Choreography & Motion:**
  - Frame 30: `Aino_Makela_CV.pdf` pill floats smoothly into the dashed dropzone; dropzone highlights in `#D8F0DF` / `#0E4D3A`.
  - Frame 75: Quick parsing progress bar sweeps across (`Reading your CV…`).
  - Frame 115: Screen smoothly transitions to the pre-filled **My CV** editor showing extracted fields cascading in (`Name: Aino Mäkelä`, `Target role: Junior Data Analyst`, `Skills: Python, SQL, Power BI`, `Certifications: Occupational Safety Card`) with the review banner (`12 fields filled — review before saving`).
- **Text Overlays:** *"Drop your existing CV"* / *"PDF or DOCX parsed in seconds — review every detail before saving."*
- **Sound Design:** Soft drag-drop swoosh (frame 30), gentle double-chime as fields populate (frame 115).

### Scene 4 — Intelligent CV Fit & Grounded Tailoring
- **Duration:** `0:25 – 0:35` (300 frames)
- **Narrative Purpose:** Show how Jobpult matches the user's CV against a saved job honestly (no fabricated skills), surfaces real strengths & gaps, and builds a tailored PDF/DOCX CV + cover letter.
- **Screen Demonstrated:** Mobile PWA **Prepare / Fit** (`#/prepare`) with the circular **Fit Ring**, strengths/gaps breakdown, and **Tailored CV / Cover letter** tabs.
- **Choreography & Motion:**
  - Frame 35: Botanical green **Fit Ring** animates smoothly from `0%` to `88%`.
  - Frame 85: Grounded **Strengths** (`Python & SQL`, `Weekly reporting`) and honest **Gap** (`Power BI`) stagger in.
  - Frame 165: Touch ripple taps **Tailored CV** → switches to the tailored summary preview with **PDF** & **DOCX** export badges ready.
- **Text Overlays:** *"Match & tailor — without making things up"* / *"Honest fit scores, grounded cover letters, and clean PDF & DOCX exports."*
- **Sound Design:** Rising harmonic swell with the fit ring (frames 35–80), crisp tab tap (frame 165).

### Scene 5 — Track Every Application
- **Duration:** `0:35 – 0:44` (270 frames)
- **Narrative Purpose:** Show calm, structured application tracking across stages (`Saved` → `Applied` → `Interview` → `Offer`) with interview dates and follow-up clarity.
- **Screen Demonstrated:** Mobile PWA **Application Tracker** (`#/tracker`), paired in 16:9 with a subtle desktop browser satellite card peeking cleanly from the edge to communicate cross-device PWA sync.
- **Choreography & Motion:**
  - Frame 55: Touch ripple taps **Move to Interview** on *Nordic Analytics Oy*.
  - Frame 85: Card lifts and settles smoothly into the **Interview** stage (`#FFE28A` butter accent), stage count rolls `1 → 2`, and the upcoming interview tile (`Thu 14:00`) illuminates.
- **Text Overlays:** *"Every application, organised"* / *"Track deadlines, interviews, and which CV you sent — on phone or desktop."*
- **Sound Design:** Soft tactile lift-and-drop pop (frame 85).

### Scene 6 — Calm Desk Overview & Outro CTA
- **Duration:** `0:44 – 0:52` (240 frames)
- **Narrative Purpose:** Bring the entire journey together with Jobpult's signature colour-block Home dashboard and close with a memorable brand lockup.
- **Visual Composition:**
  - Frames 0–90: Mobile Home dashboard colour blocks (`Saved`, `Applied`, `Interviews`, `CV Ready`) assemble crisply, then glide gently aside.
  - Frames 90–240: Centered brand finale on warm paper `#FBF7EF` with `jobpult-mark.svg`, lowercase `jobpult` wordmark, celebrating Pult (`pult-yay.svg`), tagline *"Your future, one desk at a time."*, and clean pill CTA `jobpult.com`.
- **Sound Design:** Warm major-7th resolve chord + gentle ambient fade-out to silence.
