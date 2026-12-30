"""The other pieces a dealer can choose for the video (src/lib/presentation-video/music.ts).

Written and synthesised here like the first one (video_music.py): no sample, no library, no AI.
Each lasts a whole number of bars, about 40 s, and its last notes ring over its first ones, so that
it loops without a seam under a film of a minute. All at the level of the first piece (-22 LUFS).

    python scripts/marketing/video_music_styles.py <ffmpeg>
"""
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

from video_music import SR, filtered, hz, piano, saw

ROOT = Path(__file__).resolve().parents[2]
LEVEL = -22.0
rng = np.random.default_rng(11)


class Piece:
    def __init__(self, bpm, bars):
        self.beat = 60 / bpm
        self.n = round(SR * bars * 4 * self.beat)
        self.bus = {}

    def put(self, bus, sound, beat, gain=1.0, pan=0.0):
        """Adds a sound at a beat; what goes past the end comes back at the start."""
        track = self.bus.setdefault(bus, np.zeros((2, self.n)))
        at = (round(beat * self.beat * SR) + np.arange(len(sound))) % self.n
        angle = (pan + 1) * np.pi / 4
        for side, part in enumerate((np.cos(angle), np.sin(angle))):
            np.add.at(track[side], at, sound * gain * part * 1.414)

    def room(self, bus, amount, seconds=1.8):
        """Decaying noise around a bus, wrapped like the rest."""
        size = int(seconds * SR)
        decay = np.exp(-np.arange(size) / SR * 5 / seconds)
        out = []
        for c in range(2):
            tail = np.zeros(self.n)
            tail[:size] = filtered(rng.standard_normal(size), 5000, 300) * decay
            out.append(np.fft.irfft(np.fft.rfft(self.bus[bus][c]) * np.fft.rfft(tail), self.n))
        self.bus[bus + '-room'] = np.stack(out) * amount


def shape(seconds, attack, release):
    t = np.arange(int((seconds + release) * SR)) / SR
    return t, np.minimum(1, t / attack) * np.clip((seconds + release - t) / release, 0, 1)


def pad(note, seconds, bright=1200, attack=0.4):
    t, env = shape(seconds, attack, 0.6)
    return sum(saw(hz(note) * d, t, rng.random(), bright) for d in (0.997, 1, 1.004)) * env


def rhodes(note, seconds=2.4):
    t = np.arange(int(seconds * SR)) / SR
    f = hz(note)
    bell = np.sin(2 * np.pi * f * 7 * t) * np.exp(-t * 9) * 0.5
    return np.sin(2 * np.pi * f * t + bell) * np.exp(-t * 1.5) * (1 - np.exp(-t / 0.004)) * np.clip((seconds - t) / 0.3, 0, 1)


def low(note, seconds):
    t, env = shape(seconds, 0.012, 0.06)
    f = hz(note)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)) * env * np.exp(-0.9 * t)


def kick(deep=48, seconds=0.32):
    t = np.arange(int(seconds * SR)) / SR
    return np.sin(2 * np.pi * (deep * t + 110 / 38 * (1 - np.exp(-38 * t)))) * np.exp(-t * 11) * np.clip((seconds - t) / 0.03, 0, 1)


def noise(seconds, fall, lowest, highest):
    t = np.arange(int(seconds * SR)) / SR
    return filtered(rng.standard_normal(len(t)), highest, lowest) * np.exp(-t * fall) * np.clip((seconds - t) / 0.01, 0, 1)


def elegante():
    """A lounge at 96 BPM: electric piano, round bass, brushes."""
    p = Piece(96, 16)
    chords = [(38, [60, 65, 69, 76]), (43, [59, 65, 69, 76]), (36, [59, 64, 67, 74]), (45, [60, 64, 67, 71])]
    tune = [(0, 76), (1.5, 74), (2.5, 72), (4.5, 71), (6, 69), (8, 71), (9.5, 74), (12.5, 72), (14, 67)]
    for bar in range(16):
        root, notes = chords[bar % 4]
        b = bar * 4
        for at, gain in ((0, 0.15), (1.5, 0.1), (2.75, 0.08)):
            for i, note in enumerate(notes):
                p.put('keys', rhodes(note), b + at + i * 0.012, gain, (i - 1.5) * 0.25)
        for at, step, length in ((0, 0, 1.3), (1.75, 0, 0.5), (2.5, 7, 0.8), (3.5, 12, 0.35)):
            p.put('bass', low(root + step, length * p.beat), b + at, 0.3)
        p.put('drums', kick(), b, 0.4)
        p.put('drums', kick(), b + 2.5, 0.28)
        for at in (1, 3):
            p.put('drums', noise(0.22, 18, 900, 6000), b + at, 0.09, 0.1)
        for at in np.arange(0, 4, 0.5):
            p.put('drums', noise(0.06, 60, 6000, 14000), b + at + (0.06 if at % 1 else 0), 0.05 if at % 1 else 0.03, -0.25)
    for phrase in (4, 8, 12):
        for at, note in tune:
            p.put('keys', piano(note + 12, 2.0), phrase * 4 + at, 0.13, 0.3)
    p.room('keys', 0.009)
    return p


def energique():
    """A light house beat at 120 BPM: plucked chords, a pad that breathes with the kick."""
    p = Piece(120, 20)
    chords = [(45, [57, 60, 64, 71]), (41, [57, 60, 65, 72]), (36, [55, 60, 64, 71]), (43, [55, 59, 62, 69])]
    for bar in range(20):
        root, notes = chords[bar % 4]
        b = bar * 4
        full = bar >= 4 and bar not in (15,)
        for i, note in enumerate(notes):
            p.put('pad', pad(note, 4 * p.beat, 1500, 0.05), b, 0.03, (i - 1.5) * 0.4)
        for k, at in enumerate(np.arange(0, 4, 0.5)):
            note = notes[(k * 3 + bar) % 4] + 12
            t = np.arange(int(0.45 * SR)) / SR
            p.put('pluck', saw(hz(note), t, 0, 2600) * np.exp(-t * 11) * np.minimum(1, t / 0.003), b + at, 0.1 if k % 4 else 0.13, 0.4 if k % 2 else -0.4)
        for at in range(4):
            if full or bar < 4 and at % 2 == 0:
                p.put('drums', kick(50, 0.28), b + at, 0.62)
            p.put('bass', low(root, 0.4 * p.beat), b + at + 0.5, 0.33)
            if full:
                p.put('drums', noise(0.09, 38, 7000, 15000), b + at + 0.5, 0.09, 0.2)
        if full:
            for at in (1, 3):
                p.put('drums', noise(0.17, 24, 900, 7000), b + at, 0.17)
    # The pad and the plucks step back on each beat.
    phase = (np.arange(p.n) / SR / p.beat) % 1
    for bus in ('pad', 'pluck'):
        p.bus[bus] *= 0.35 + 0.65 * np.minimum(1, phase / 0.45)
    p.room('pluck', 0.011, 1.3)
    return p


def cinema():
    """A slow rise at 72 BPM: strings, a steady ostinato, deep drums."""
    p = Piece(72, 12)
    chords = [(38, [57, 62, 65]), (34, [58, 62, 65]), (41, [57, 60, 65]), (36, [55, 60, 64])]
    for bar in range(12):
        root, notes = chords[bar % 4]
        b = bar * 4
        rise = 0.55 + 0.45 * min(1, bar / 7) if bar < 11 else 0.6
        for i, note in enumerate([root, root + 12, *notes]):
            p.put('strings', pad(note, 4 * p.beat, 900 + 900 * rise, 0.7), b, 0.034 * rise, (i - 2) * 0.3)
        for k, at in enumerate(np.arange(0, 4, 0.5)):
            t = np.arange(int(0.5 * SR)) / SR
            note = notes[[0, 2, 1, 2][k % 4]] + 12
            p.put('ostinato', saw(hz(note), t, 0, 1900) * np.exp(-t * 7) * np.minimum(1, t / 0.012), b + at, (0.09 if k % 4 else 0.13) * rise, 0.25)
        if bar >= 2:
            p.put('drums', kick(41, 0.9) * np.exp(-np.arange(int(0.9 * SR)) / SR), b, 0.75 * rise)
            p.put('drums', kick(46, 0.6), b + 2.5, 0.4 * rise)
            if bar % 4 == 3:
                for at, gain in ((3, 0.35), (3.25, 0.4), (3.5, 0.5), (3.75, 0.55)):
                    p.put('drums', kick(52, 0.4), b + at, gain * rise)
        if bar in (4, 6, 8, 10):
            for at, note in ((0, notes[2] + 12), (2, notes[1] + 12)):
                p.put('strings', pad(note, 2 * p.beat, 2200, 0.35), b + at, 0.05, 0.1)
    for bus, amount in (('strings', 0.004), ('ostinato', 0.01), ('drums', 0.004)):
        p.room(bus, amount, 2.6)
    return p


def loudness(ffmpeg, file):
    said = subprocess.run([ffmpeg, '-hide_banner', '-i', file, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True, check=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', said)[-1])


def main(ffmpeg):
    for compose in (elegante, energique, cinema):
        p = compose()
        mix = np.stack([filtered(c, 13000, 30) for c in sum(p.bus.values())])
        mix *= 0.5 / np.abs(mix).max()
        with tempfile.TemporaryDirectory() as folder:
            raw = Path(folder) / 'music.wav'

            def write():
                with wave.open(str(raw), 'wb') as f:
                    f.setnchannels(2)
                    f.setsampwidth(2)
                    f.setframerate(SR)
                    f.writeframes((np.clip(mix, -1, 1).T * 32767).astype('<i2').tobytes())
            write()
            mix = np.tanh(mix * 10 ** ((LEVEL - loudness(ffmpeg, raw)) / 20))
            write()
            name = compose.__name__
            out = ROOT / f'src/lib/presentation-video/musique-{name}.m4a'
            subprocess.run([ffmpeg, '-v', 'error', '-y', '-i', raw, '-c:a', 'aac', '-b:a', '192k', out], check=True)
            print(name, round(p.n / SR, 2), 's', loudness(ffmpeg, out), 'LUFS, peak', round(float(np.abs(mix).max()), 2), out.stat().st_size)
    # What the form plays before choosing: twenty seconds of each.
    folder = ROOT / 'public/music'
    folder.mkdir(exist_ok=True)
    for name, file in (('calme', 'musique'), ('elegante', 'musique-elegante'), ('energique', 'musique-energique'), ('cinema', 'musique-cinema')):
        start = '8' if name in ('energique', 'cinema') else '0'
        subprocess.run([ffmpeg, '-v', 'error', '-y', '-ss', start, '-i', ROOT / f'src/lib/presentation-video/{file}.m4a', '-t', '20', '-af', 'afade=t=out:st=18.5:d=1.5', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', folder / f'{name}.m4a'], check=True)


if __name__ == '__main__':
    main(sys.argv[1])
