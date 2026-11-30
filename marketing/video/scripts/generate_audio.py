#!/usr/bin/env python3
"""Zero-dependency procedural soundtrack + UI SFX generator for the Jobpult product demo video.

Generates public/audio/soundtrack.wav (44.1 kHz, 16-bit stereo, 49.5s) using only Python stdlib:
- Warm Rhodes-like ambient chord progression (Fmaj9 -> Dm9 -> Bbmaj7 -> C6/9)
- Gentle pulse & air
- Frame-synced UI micro-SFX matching the exact storyboard beats across all 6 scenes.
"""

import math
import struct
import wave
from pathlib import Path

SR = 44100
FPS = 30
TOTAL_FRAMES = 1485
DURATION = TOTAL_FRAMES / FPS
OUT_FILE = Path(__file__).resolve().parent.parent / "public" / "audio" / "soundtrack.wav"


def env_adsr(t, dur, a=0.02, d=0.12, s=0.65, r=0.25):
    if t < 0 or t > dur:
        return 0.0
    if t < a:
        return t / max(a, 1e-6)
    if t < a + d:
        return 1.0 - (1.0 - s) * ((t - a) / max(d, 1e-6))
    if t < dur - r:
        return s
    return max(0.0, s * ((dur - t) / max(r, 1e-6)))


def add_tone(buf_l, buf_r, start_s, dur_s, freq, amp=0.06, pan=0.0, harmonics=(1.0, 0.28, 0.09)):
    start_i = max(0, int(start_s * SR))
    end_i = min(len(buf_l), int((start_s + dur_s) * SR))
    gain_l = amp * (0.5 * (1.0 - pan))
    gain_r = amp * (0.5 * (1.0 + pan))
    for i in range(start_i, end_i):
        t = (i - start_i) / SR
        e = env_adsr(t, dur_s, a=0.06, d=0.35, s=0.55, r=min(0.9, dur_s * 0.4))
        val = 0.0
        for h_idx, h_amp in enumerate(harmonics, start=1):
            val += h_amp * math.sin(2.0 * math.pi * freq * h_idx * t)
        buf_l[i] += val * e * gain_l
        buf_r[i] += val * e * gain_r


def add_click(buf_l, buf_r, frame, freq=920.0, amp=0.14):
    """Crisp, warm UI tap micro-SFX."""
    start_s = frame / FPS
    dur_s = 0.055
    start_i = max(0, int(start_s * SR))
    end_i = min(len(buf_l), int((start_s + dur_s) * SR))
    for i in range(start_i, end_i):
        t = (i - start_i) / SR
        e = math.exp(-t * 75.0)
        f = freq * (1.0 - 0.35 * (t / dur_s))
        v = math.sin(2.0 * math.pi * f * t) * e * amp
        buf_l[i] += v
        buf_r[i] += v


def add_chime(buf_l, buf_r, frame, notes=(523.25, 659.25, 783.99), amp=0.09):
    """Soft ascending confirmation chime."""
    base_s = frame / FPS
    for idx, f in enumerate(notes):
        s0 = base_s + idx * 0.075
        dur = 0.55
        start_i = max(0, int(s0 * SR))
        end_i = min(len(buf_l), int((s0 + dur) * SR))
        for i in range(start_i, end_i):
            t = (i - start_i) / SR
            e = (1.0 - math.exp(-t * 140.0)) * math.exp(-t * 6.5)
            v = (math.sin(2.0 * math.pi * f * t) + 0.25 * math.sin(4.0 * math.pi * f * t)) * e * amp
            buf_l[i] += v * (0.95 if idx % 2 == 0 else 1.05)
            buf_r[i] += v * (1.05 if idx % 2 == 0 else 0.95)


def add_whoosh(buf_l, buf_r, frame, dur_s=0.35, amp=0.06):
    """Subtle resonant sweep for scene transitions and PDF drop."""
    start_s = frame / FPS
    start_i = max(0, int(start_s * SR))
    end_i = min(len(buf_l), int((start_s + dur_s) * SR))
    for i in range(start_i, end_i):
        t = (i - start_i) / SR
        p = t / dur_s
        e = math.sin(math.pi * p) ** 1.6
        f = 180.0 + 360.0 * p
        v = math.sin(2.0 * math.pi * f * t) * e * amp
        buf_l[i] += v
        buf_r[i] += v


def main():
    n = int(DURATION * SR)
    buf_l = [0.0] * n
    buf_r = [0.0] * n

    # Warm, calm chord progression in F major (4 bars x 3.2s each, looping cleanly)
    chords = [
        [174.61, 220.00, 261.63, 329.63, 392.00],  # Fmaj9
        [146.83, 220.00, 261.63, 329.63, 349.23],  # Dm9
        [116.54, 174.61, 220.00, 293.66, 349.23],  # Bbmaj7
        [130.81, 196.00, 220.00, 293.66, 329.63],  # C6/9
    ]
    bar = 3.2
    t = 0.0
    idx = 0
    while t < DURATION - 1.5:
        chord = chords[idx % len(chords)]
        dur = min(bar + 0.35, DURATION - t)
        for ni, freq in enumerate(chord):
            pan = -0.35 + (ni / max(1, len(chord) - 1)) * 0.7
            add_tone(buf_l, buf_r, t, dur, freq, amp=0.042, pan=pan)
        # Gentle soft pluck arpeggio on beats 2 and 4
        if t + 1.6 < DURATION - 2.0:
            add_tone(buf_l, buf_r, t + 1.6, 0.7, chord[-1] * 2.0, amp=0.022, pan=0.25, harmonics=(1.0, 0.15))
        t += bar
        idx += 1

    # Frame-synced UI SFX (global frame offsets accounting for 15-frame transitions)
    # Scene 1 (starts 0): brand reveal whoosh at frame 95
    add_whoosh(buf_l, buf_r, 95, dur_s=0.4, amp=0.055)

    # Scene 2 (starts 195): tap filter (240), filter pop (270), tap Save (350)
    add_click(buf_l, buf_r, 240, freq=880.0)
    add_click(buf_l, buf_r, 270, freq=1120.0, amp=0.09)
    add_chime(buf_l, buf_r, 350, notes=(587.33, 880.0), amp=0.085)

    # Scene 3 (starts 450): PDF drop whoosh (480), parsed fields chime (565)
    add_whoosh(buf_l, buf_r, 480, dur_s=0.35, amp=0.06)
    add_chime(buf_l, buf_r, 565, notes=(523.25, 659.25, 783.99), amp=0.085)

    # Scene 4 (starts 705): fit ring chime (785), tap Tailored CV (870)
    add_chime(buf_l, buf_r, 785, notes=(440.0, 587.33, 698.46), amp=0.08)
    add_click(buf_l, buf_r, 870, freq=960.0)

    # Scene 5 (starts 990): tap Move to Interview (1045), card drop pop (1075)
    add_click(buf_l, buf_r, 1045, freq=860.0)
    add_chime(buf_l, buf_r, 1075, notes=(523.25, 698.46), amp=0.08)

    # Scene 6 (starts 1245): finale resolve chord (1335)
    add_chime(buf_l, buf_r, 1335, notes=(349.23, 440.0, 523.25, 659.25), amp=0.09)

    # Master fade-in (0.8s) and fade-out (2.2s) + soft limiter
    fade_in = int(0.8 * SR)
    fade_out = int(2.2 * SR)
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT_FILE), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for i in range(n):
            g = 1.0
            if i < fade_in:
                g = i / fade_in
            elif i > n - fade_out:
                g = max(0.0, (n - i) / fade_out)
            l = math.tanh(buf_l[i] * g * 1.45)
            r = math.tanh(buf_r[i] * g * 1.45)
            frames.extend(struct.pack("<hh", int(l * 31000), int(r * 31000)))
        wf.writeframes(bytes(frames))
    print(f"Wrote {OUT_FILE} ({DURATION:.1f}s)")


if __name__ == "__main__":
    main()
