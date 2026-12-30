"""Music of the presentation video (src/lib/presentation-video/musique.m4a).

An original piece written and synthesised here, note by note: no sample, no library, no AI, so a
dealer can publish it on Instagram, TikTok or YouTube without owing anyone anything.
A soft one, without drums: a felt piano over held chords, that leaves room for the voice.
80 BPM, 39 s: longer than the longest video (35 s), which fades it out where it ends (render.server.ts).

    python scripts/marketing/video_music.py <ffmpeg>
"""
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 48_000
BEAT = 0.75
SECONDS = 39
OUT = Path(__file__).resolve().parents[2] / 'src/lib/presentation-video/musique.m4a'
N = SR * SECONDS
rng = np.random.default_rng(7)

# One chord per bar of three seconds. Bass note, then the chord (MIDI).
CHORDS = [
    (41, [57, 60, 64, 67]), (45, [60, 64, 67, 71]), (43, [59, 62, 64, 67]), (40, [59, 62, 64, 67]),
    (41, [57, 60, 64, 67]), (45, [60, 64, 67, 71]), (38, [57, 60, 65, 69]), (43, [59, 62, 67, 69]),
    (41, [57, 60, 64, 67]), (45, [60, 64, 67, 71]), (38, [57, 60, 65, 69]), (43, [59, 62, 67, 69]),
    (41, [57, 60, 64, 67]),
]


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def place(bus, sound, at, gain=1.0, pan=0.0):
    start = int(at * SR)
    sound = sound[:max(0, N - start)]
    angle = (pan + 1) * np.pi / 4
    bus[0, start:start + len(sound)] += sound * gain * np.cos(angle) * 1.414
    bus[1, start:start + len(sound)] += sound * gain * np.sin(angle) * 1.414


def filtered(x, low=None, high=None, slope=2):
    """Smooth low-pass and high-pass, in the frequency domain."""
    f = np.fft.rfftfreq(x.shape[-1], 1 / SR)
    curve = np.ones_like(f)
    if low:
        curve /= np.sqrt(1 + (f / low) ** (2 * slope))
    if high:
        curve *= 1 - 1 / np.sqrt(1 + (f / high) ** (2 * slope))
    return np.fft.irfft(np.fft.rfft(x) * curve, x.shape[-1])


def saw(freq, t, phase=0.0, brightness=3000):
    """Band-limited: the harmonics are added one by one and stop well before the ear hears aliasing."""
    out = np.zeros_like(t)
    for k in range(1, max(2, int(9000 / freq))):
        out += np.sin(2 * np.pi * k * (freq * t + phase)) / k / (1 + (k * freq / brightness) ** 2)
    return out


def pad(note, seconds, side):
    t = np.arange(int((seconds + 0.5) * SR)) / SR
    voice = sum(saw(hz(note) * (1 + d * side), t, rng.random(), 1100) for d in (-0.003, 0.0012, 0.0045))
    return voice * np.minimum(1, t / 0.5) * np.clip((seconds + 0.5 - t) / 0.5, 0, 1)


def piano(note, seconds=2.6):
    """A felt piano: round, few harmonics, each dying sooner than the one below."""
    t = np.arange(int(seconds * SR)) / SR
    f = hz(note)
    body = sum(np.sin(2 * np.pi * f * k * (1 + 0.0004 * k * k) * t) * np.exp(-t * (1.1 + 0.9 * k)) / k ** 2.1 for k in range(1, 7))
    return body * (1 - np.exp(-t / 0.006)) * np.clip((seconds - t) / 0.4, 0, 1)


def bass(note, seconds):
    t = np.arange(int(seconds * SR)) / SR
    f = hz(note)
    tone = np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t)
    return tone * np.minimum(1, t / 0.08) * np.clip((seconds - t) / 0.5, 0, 1) * np.exp(-0.4 * t)


def main(ffmpeg):
    held, melody, low = (np.zeros((2, N)) for _ in range(3))
    for bar, (root, chord) in enumerate(CHORDS):
        at = bar * 4 * BEAT
        for note in chord:
            place(held, pad(note, 4 * BEAT, 1), at, 0.022, -0.6)
            place(held, pad(note, 4 * BEAT, -1), at, 0.022, 0.6)
        place(low, bass(root, 4 * BEAT + 0.4), at, 0.15)
        # Slow broken chord, the last eighth left empty; every other bar answers an octave up.
        steps = [(0, 0), (1, 2), (2, 1), (3, 3), (4, 2), (6, 1)] if bar % 2 == 0 else [(0, 1), (1, 3), (2, 2), (4, 3), (5, 2)]
        for step, degree in steps:
            touch = 0.3 if step == 0 else 0.21 + 0.03 * rng.random()
            place(melody, piano(chord[degree] + 12), at + step * BEAT / 2 + 0.012 * rng.random(), touch, 0.3 if step % 2 else -0.2)

    # A room around the melody and the chords: decaying noise, its own on each side.
    length = int(2.4 * SR)
    decay = np.exp(-np.arange(length) / SR * 2.6)
    wet = melody * 0.9 + held * 0.4
    size = 2 ** int(np.ceil(np.log2(N + length)))
    room = np.stack([
        np.fft.irfft(np.fft.rfft(wet[c], size) * np.fft.rfft(filtered(rng.standard_normal(length), 6000, 300) * decay, size), size)[:N]
        for c in range(2)
    ]) * 0.013
    mix = np.stack([filtered(c, 9000, 30) for c in held + low + melody + room])
    mix *= 0.3 / np.abs(mix).max()  # about -22 LUFS: heard, never in front

    with tempfile.TemporaryDirectory() as folder:
        raw = Path(folder) / 'music.wav'
        with wave.open(str(raw), 'wb') as f:
            f.setnchannels(2)
            f.setsampwidth(2)
            f.setframerate(SR)
            f.writeframes((mix.T * 32767).astype('<i2').tobytes())
        subprocess.run([ffmpeg, '-v', 'error', '-y', '-i', raw, '-c:a', 'aac', '-b:a', '256k', OUT], check=True)
    print(OUT, OUT.stat().st_size)


if __name__ == '__main__':
    main(sys.argv[1])
