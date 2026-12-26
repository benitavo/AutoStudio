"""Music of the presentation video (src/lib/presentation-video/musique.m4a).

An original piece written and synthesised here, note by note: no sample, no library, no AI, so a
dealer can publish it on Instagram, TikTok or YouTube without owing anyone anything.
120 BPM, 16 s: longer than the longest video, which fades it out where it ends (render.server.ts).

    python scripts/marketing/video_music.py <ffmpeg>
"""
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 48_000
BEAT = 0.5
SECONDS = 16
OUT = Path(__file__).resolve().parents[2] / 'src/lib/presentation-video/musique.m4a'
N = SR * SECONDS
rng = np.random.default_rng(7)

# One chord per bar of two seconds: Fmaj9, G6, Am9, Em7, twice. Bass note, then the chord (MIDI).
CHORDS = [
    (41, [57, 60, 64, 67]), (43, [59, 62, 64, 67]), (45, [60, 64, 67, 71]), (40, [59, 62, 64, 67]),
    (41, [57, 60, 64, 67]), (43, [59, 62, 67, 71]), (45, [60, 64, 67, 71]), (45, [60, 64, 69, 72]),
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
    voice = sum(saw(hz(note) * (1 + d * side), t, rng.random(), 2400) for d in (-0.003, 0.0012, 0.0045))
    return voice * np.minimum(1, t / 0.12) * np.clip((seconds + 0.5 - t) / 0.5, 0, 1)


def pluck(note):
    t = np.arange(int(0.7 * SR)) / SR
    f = hz(note)
    body = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (6 + 5 * k)) / k ** 1.3 for k in range(1, 9))
    return body * np.minimum(1, t / 0.003) * np.clip((0.7 - t) / 0.1, 0, 1)


def bass(note, seconds):
    t = np.arange(int(seconds * SR)) / SR
    f = hz(note)
    tone = np.sin(2 * np.pi * f * t) + 0.45 * np.sin(4 * np.pi * f * t) + 0.2 * np.sin(6 * np.pi * f * t)
    return np.tanh(1.3 * tone) * np.minimum(1, t / 0.006) * np.clip((seconds - t) / 0.04, 0, 1) * np.exp(-1.2 * t)


def kick():
    t = np.arange(int(0.35 * SR)) / SR
    phase = 2 * np.pi * (48 * t + 110 * (1 - np.exp(-t * 32)) / 32)
    return np.tanh(1.6 * np.sin(phase) * np.exp(-t * 9)) * np.clip((0.35 - t) / 0.05, 0, 1)


def noise(seconds, decay, low, high):
    t = np.arange(int(seconds * SR)) / SR
    return filtered(rng.standard_normal(len(t)), low, high) * np.exp(-t * decay)


def clap():
    out = noise(0.3, 22, 6500, 900)
    for delay in (0.011, 0.023):
        start = int(delay * SR)
        out[start:] += noise(0.3, 30, 6500, 900)[:len(out) - start] * 0.7
    return out


def main(ffmpeg):
    held, melody, low, drums = (np.zeros((2, N)) for _ in range(4))
    for bar, (root, chord) in enumerate(CHORDS):
        at = bar * 4 * BEAT
        for i, note in enumerate(chord):
            place(held, pad(note, 4 * BEAT, 1), at, 0.05, -0.6)
            place(held, pad(note, 4 * BEAT, -1), at, 0.05, 0.6)
        # Broken chord in eighths and sixteenths, an octave up, with a rest that lets it breathe.
        for step, degree in [(0, 0), (3, 2), (6, 1), (8, 3), (11, 2), (14, 1)]:
            place(melody, pluck(chord[degree] + 12), at + step * BEAT / 4, 0.27 if step else 0.33, 0.35 if step % 2 else -0.25)
        # The beat comes in with the second bar: the first photo opens on the chord alone.
        if bar == 0:
            place(low, bass(root, 1.9), at, 0.24)
            continue
        for step, length in [(0, 0.7), (3, 0.4), (6, 0.45), (10, 0.45), (14, 0.25)]:
            place(low, bass(root + (12 if step == 14 else 0), length), at + step * BEAT / 4, 0.3)
        for beat in range(4):
            place(drums, kick(), at + beat * BEAT, 0.52)
            place(drums, noise(0.12, 38, 14000, 7000), at + (beat + 0.5) * BEAT, 0.34, 0.2)
            for quarter in (0.25, 0.75):
                place(drums, noise(0.05, 90, 14000, 8000), at + (beat + quarter) * BEAT, 0.16, -0.3)
            if beat % 2:
                place(drums, clap(), at + beat * BEAT, 0.28)
    # A breath of air rises into the beat.
    t = np.arange(int(1.0 * SR)) / SR
    place(drums, filtered(rng.standard_normal(len(t)), 9000, 2500) * t ** 3, 1.0, 0.13)

    # Chords and bass step back at each kick, as in any house record.
    time = np.arange(N) / SR
    duck = np.where(time < 4 * BEAT, 1, 1 - 0.6 * np.exp(-(time % BEAT) * 9))
    # A room around the melody and the chords: decaying noise, its own on each side.
    length = int(1.6 * SR)
    decay = np.exp(-np.arange(length) / SR * 4.2)
    wet = melody * 0.9 + held * 0.4
    size = 2 ** int(np.ceil(np.log2(N + length)))
    room = np.stack([
        np.fft.irfft(np.fft.rfft(wet[c], size) * np.fft.rfft(filtered(rng.standard_normal(length), 6000, 300) * decay, size), size)[:N]
        for c in range(2)
    ]) * 0.013
    mix = np.stack([filtered(c, 15000, 28) for c in (held + low) * duck + melody + room * (0.5 + 0.5 * duck) + drums])
    mix = np.tanh(mix / np.abs(mix).max() * 0.8)
    mix *= 0.6 / np.abs(mix).max()  # about -14 LUFS, the level the networks play at

    with tempfile.TemporaryDirectory() as folder:
        raw = Path(folder) / 'music.wav'
        with wave.open(str(raw), 'wb') as f:
            f.setnchannels(2)
            f.setsampwidth(2)
            f.setframerate(SR)
            f.writeframes((mix.T * 32767).astype('<i2').tobytes())
        subprocess.run([ffmpeg, '-v', 'error', '-y', '-i', raw, '-c:a', 'aac', '-b:a', '256k', OUT], check=True)
    print(OUT, OUT.stat().st_size)


main(sys.argv[1])
