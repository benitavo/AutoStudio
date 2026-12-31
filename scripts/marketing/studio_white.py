"""The white studio, really white (31/12/2026).

The 3D room of decor_views.py came out light grey under a black ceiling, and the image model copied
both: a grey cyclorama with a dark band above the car. This takes the pictures written by
decor_views.py and gives them the light of a catalogue studio: the ceiling becomes the wall going on
upwards, the greys rise to near white, the soft turn between wall and floor stays.

    python scripts/marketing/studio_white.py            # run once after decor_views.py
"""
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parents[2] / 'public/background/angles/studio-blanc'
# Luminance measured in the renders, and what it becomes.
FROM, TO = [0, 170, 184, 200, 215, 255], [0, 226, 233, 239, 245, 252]


def whiten(path: Path) -> None:
    grey = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    h, w = grey.shape
    if grey[: h // 20].min() > 200:
        print(path.name, 'already white')
        return
    smooth = cv2.GaussianBlur(grey, (0, 0), 3)
    # The lowest dark pixel of each column is the edge of the ceiling.
    dark = smooth[: h // 2] < 150
    edge = np.where(dark.any(0), h // 2 - 1 - dark[::-1].argmax(0), 0)
    # Where the light itself meets the wall, no dark line tells: the ceiling ends as low as beside it.
    edge = np.where(edge > 0, edge, edge.max())
    edge = cv2.dilate(edge.astype(np.float32)[None], np.ones((1, w // 12 | 1)))[0] + h * 0.035
    edge = cv2.GaussianBlur(edge[None], (0, 0), w / 40)[0]
    out = np.interp(grey, FROM, TO).astype(np.float32)
    # One tone above the edge: the wall's own, a touch lighter towards the top.
    tone = np.array([out[int(e) : int(e) + max(4, h // 40), x].mean() for x, e in enumerate(edge)], np.float32)
    tone = cv2.GaussianBlur(tone[None], (0, 0), w / 20)[0]
    y = np.arange(h, dtype=np.float32)[:, None]
    ceiling = tone[None] + (246 - tone[None]) * np.clip((edge[None] - y) / (h * 0.3), 0, 1)
    blend = np.clip((y - edge[None]) / (h * 0.06), 0, 1)
    out = ceiling * (1 - blend) + out * blend
    # A little grain, or eight bits show bands in so slow a gradient.
    out += np.random.default_rng(1).normal(0, 0.7, out.shape)
    cv2.imwrite(str(path), cv2.merge([np.clip(out, 0, 255).astype(np.uint8)] * 3), [cv2.IMWRITE_JPEG_QUALITY, 93])
    print(path.name, 'done')


for name in sys.argv[1:] or sorted(p.name for p in HERE.glob('*.jpg')):
    whiten(HERE / name)
