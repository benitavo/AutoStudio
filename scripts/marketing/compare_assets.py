"""Pictures of the home page's before/after comparator (chapter 3), public/compare/.

For each sample car: the "before" photo, and VirtuAuto's real render of it on each of the
editor's four backgrounds (render.ts, the product's prompt and model, 2K), warped onto the photo's
frame (same similarity fit as prepare_v2.py). The comparator slides one over the other, so a
render is only kept if the car did not move: the fit must be a pure downscale by the photo/render
size ratio, with enough matching points. A render that fails is reported and left out.

The sample cars' "before" photos (scripts/marketing/sources/<car>.webp) were generated for the
demo (render.ts --scene=<car>): generic designs, no brand, no plate text, shot like a dealer's phone
photo on his lot. The pages say so. Premium cars since 2026-11-23, a mainstream city car
(citadine) since 2026-12-13.

Since 2026-11-24 the backgrounds are real interiors (showrooms, studios), and the model often draws
the car smaller to fit the room's perspective. Such a render is then framed on the photo: a plain
zoom into the real render, so the car lands exactly where it is on the photo (nothing redrawn). It
is refused only if the zoomed frame would leave the render, or the fit rotates the picture.
The whole, unframed render is kept too, for the sections that show the room.

Output, per car (2000 x 1500 for high-density screens, `-sm` at 1000 x 750, quality 84, `-md` at
720 x 540, quality 80, what a phone screen needs):
  public/compare/<car>/before.webp and its -sm, -md,
  <decor>.webp (framed on the photo), thumb-<name>.webp (240 x 180)
  public/renders/<car>/<decor>.webp (the whole render), -sm

Needs Pillow, NumPy and OpenCV. Run from the repository root, naming the cars to (re)build:
  python scripts/marketing/compare_assets.py citadine
The renders are not committed: rebuilding a car needs its renders in scripts/marketing/renders/.
"""
from __future__ import annotations

import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

OUT = ROOT / "public" / "compare"
DECORS = ["showroom-nuit", "studio-noir", "showroom-lumiere", "studio-blanc"]
CARS = ["coupe", "suv", "berline", "sportive", "citadine"]
W, H = 2000, 1500
# Draws tried in order: a second draw ("q") replaces a first one that moved the car.
# Since 2026-12-14 only renders of the corrected product (a showroom sent at the car's angle,
# background-reference.server.ts): first draw "f", redraws "f2", "f3". Studio renders are kept from
# the 2026-11-24 draws ("n", "o", "t"): a seamless studio has no wall to align with.
TAGS = ["f", "f2", "f3", "n", "o", "t"]
# Draws seen by eye and refused although aligned: the car changed. Never shown.
REJECTED: dict[str, str] = {}


def load(path: Path) -> np.ndarray:
    return np.asarray(Image.open(path).convert("RGB"))


def save(img: np.ndarray, path: Path) -> None:
    pil = Image.fromarray(img).resize((W, H), Image.Resampling.LANCZOS)
    pil.save(path.with_suffix(".webp"), quality=84, method=6)
    pil.resize((W // 2, H // 2), Image.Resampling.LANCZOS).save(path.parent / f"{path.stem}-sm.webp", quality=84, method=6)
    pil.resize((720, 540), Image.Resampling.LANCZOS).save(path.parent / f"{path.stem}-md.webp", quality=80, method=6)
    pil.resize((240, 180), Image.Resampling.LANCZOS).save(path.parent / f"thumb-{path.stem}.webp", quality=80, method=6)


def align_to_photo(render: np.ndarray, photo: np.ndarray) -> np.ndarray:
    """2x3 similarity from the render's pixels to the photo's, fitted on ORB matches (the car)."""
    orb = cv2.ORB_create(nfeatures=8000)
    ka, da = orb.detectAndCompute(cv2.cvtColor(render, cv2.COLOR_RGB2GRAY), None)
    kb, db = orb.detectAndCompute(cv2.cvtColor(photo, cv2.COLOR_RGB2GRAY), None)
    pairs = cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(da, db, k=2)
    good = [p[0] for p in pairs if len(p) == 2 and p[0].distance < 0.75 * p[1].distance]
    pa = np.float32([ka[m.queryIdx].pt for m in good])
    pb = np.float32([kb[m.trainIdx].pt for m in good])
    m, inliers = cv2.estimateAffinePartial2D(pa, pb, method=cv2.RANSAC, ransacReprojThreshold=2.0)
    print(f"  align: {len(good)} matches, {int(inliers.sum())} inliers, scale {np.hypot(m[0, 0], m[0, 1]):.4f}, shift {m[:, 2].round(1)}")
    return m


def aligned(photo: np.ndarray, render_file: Path) -> np.ndarray | None:
    render = load(render_file)
    small = cv2.resize(photo, (1200, round(1200 * photo.shape[0] / photo.shape[1])), interpolation=cv2.INTER_AREA)
    m = align_to_photo(render, small)
    scale = float(np.hypot(m[0, 0], m[0, 1]))
    angle = float(np.degrees(np.arctan2(m[1, 0], m[0, 0])))
    to_out = np.array([[W / small.shape[1], 0, 0], [0, H / small.shape[0], 0]], np.float64)
    m_out = to_out @ np.vstack([m, [0, 0, 1]])
    # The output frame's corners, back in the render: they must all fall inside it (a zoom, no border).
    inv = cv2.invertAffineTransform(m_out)
    corners = np.array([[0, 0, 1], [W, 0, 1], [0, H, 1], [W, H, 1]], np.float64) @ inv.T
    inside = (corners[:, 0] >= -2).all() and (corners[:, 0] <= render.shape[1] + 2).all() and (corners[:, 1] >= -2).all() and (corners[:, 1] <= render.shape[0] + 2).all()
    zoom = (small.shape[1] / render.shape[1]) / scale
    if abs(angle) > 1.5 or not inside:
        print(f"  REFUSÉ {render_file.name} : cadrage impossible (angle {angle:.2f}°, zoom {zoom:.2f}, dans le rendu : {inside})")
        return None
    if zoom > 1.01:
        print(f"  recadré {render_file.name} : zoom {zoom:.2f} sur le rendu pour retrouver la place de la voiture")
    return cv2.warpAffine(render, m_out, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


def main() -> None:
    cars = sys.argv[1:]
    unknown = [c for c in cars if c not in CARS]
    if not cars or unknown:
        sys.exit(f"usage: compare_assets.py <car>... parmi {', '.join(CARS)}")
    missing = 0
    for car in cars:
        print(car)
        out = OUT / car
        out.mkdir(parents=True, exist_ok=True)
        photo = load(HERE / "sources" / f"{car}.webp")
        save(photo, out / "before")
        for d in DECORS:
            img = None
            for tag in TAGS:
                f = HERE / "renders" / f"{car}__{d}__gemini-nano-banana-2.1__{tag}.png"
                if f.name in REJECTED:
                    print(f"  REFUSÉ {f.name} : {REJECTED[f.name]}")
                    continue
                if f.exists() and (img := aligned(photo, f)) is not None:
                    break
            if img is None:
                missing += 1
                print(f"  MANQUANT {car} {d}")
            else:
                save(img, out / d)
                whole = ROOT / "public" / "renders" / car
                whole.mkdir(parents=True, exist_ok=True)
                pil = Image.open(f).convert("RGB").resize((2000, 1493), Image.Resampling.LANCZOS)
                pil.save(whole / f"{d}.webp", quality=84, method=6)
                pil.resize((1000, 747), Image.Resampling.LANCZOS).save(whole / f"{d}-sm.webp", quality=84, method=6)
    print("manquants :", missing)


if __name__ == "__main__":
    main()
