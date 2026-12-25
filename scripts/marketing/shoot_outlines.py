"""Car outlines laid over the camera by the guided shoot (src/components/app/GuidedShoot.tsx).

A plain five-door car is modelled in metres and seen from the place where the dealer should stand:
1.30 m high (chest height), 5.5 m from the car. The outline is therefore right in perspective, and a
photo that fills it was taken from about that height and distance. Rewrites
src/components/app/guided-shoot-outlines.ts.

    python scripts/marketing/shoot_outlines.py [preview.png]      (NumPy, OpenCV)
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

EYE, DIST = 1.30, 5.5
W, H = 400, 300          # viewBox of the 4:3 frame
SS = 5                   # drawn larger, for smooth contours
# Azimuth from the car's front towards its left side, and share of the frame's width it fills.
VIEWS = {'front': (0, .56), 'front34': (42, .84), 'side': (90, .88), 'rear34': (138, .84), 'rear': (180, .56)}

HOOD = np.array([(-2.2, .74), (-2.17, .88), (-2.08, .99), (-1.9, 1.01), (1.15, .97), (1.55, .93), (1.85, .85), (2.05, .74), (2.15, .63), (2.2, .50)])


def smooth(points, n=400, sigma=8):
    """The polyline with its corners rounded."""
    x = np.linspace(points[0, 0], points[-1, 0], n)
    y = np.interp(x, points[:, 0], points[:, 1])
    k = np.exp(-.5 * (np.arange(-3 * sigma, 3 * sigma + 1) / sigma) ** 2)
    return x, np.convolve(np.pad(y, 3 * sigma, mode='reflect', reflect_type='odd'), k / k.sum(), 'valid')


BELT = smooth(HOOD)


def belt(x):
    return np.interp(x, *BELT)


def half(x):
    return .90 * (1 - .30 * abs(x / 2.2) ** 7)


def bulge(z):
    return 1 - .10 * abs((z - .62) / .42) ** 2.2


def cabin(t, s, front=1.28, rear=-2.10):
    """Point of the cabin's side at height t (0 belt, 1 roof) and s (0 rear, 1 front)."""
    xf = front + (.38 - front) * t
    xr = rear + (-1.80 - rear) * t ** 1.6
    x = xr + (xf - xr) * s
    z = belt(x) * (1 - t) + 1.50 * t - .07 * t * abs(2 * s - 1) ** 3
    return x, min(.83, half(x) * .93) - .20 * t, z


def quads(fn, us, vs):
    p = np.array([[fn(u, v) for v in vs] for u in us])
    return [np.array([p[i, j], p[i + 1, j], p[i + 1, j + 1], p[i, j + 1]])
            for i in range(len(us) - 1) for j in range(len(vs) - 1)]


def model():
    """[(region, quad in metres)]: regions are what gets its own line."""
    out = []
    add = lambda name, q: out.extend((name, f) for f in q)
    xs, unit = np.linspace(-2.2, 2.2, 60), np.linspace(0, 1, 14)
    low = lambda x: .24 + .06 * abs(x / 2.2) ** 8
    for s in (1, -1):
        add('body', quads(lambda x, v: (x, s * half(x) * bulge(low(x) + (belt(x) - low(x)) * v), low(x) + (belt(x) - low(x)) * v), xs, unit))
        add('cabin', quads(lambda u, t: (cabin(t, u)[0], s * cabin(t, u)[1], cabin(t, u)[2]), np.linspace(0, 1, 40), unit))
        # Side windows, either side of the centre pillar.
        for name, a, b in ((f'glassF{s}', .52, .93), (f'glassR{s}', .13, .48)):
            add(name, quads(lambda u, t: (cabin(t, u)[0], s * (cabin(t, u)[1] + .012), cabin(t, u)[2]), np.linspace(a, b, 20), np.linspace(.08, .86, 10)))
        for wx in (1.36, -1.32):
            ring = np.linspace(0, 2 * np.pi, 49)
            add(f'tyre{wx}{s}', quads(lambda a, r: (wx + r * np.cos(a), s * .885, .33 + r * np.sin(a)), ring, [0, .33]))
            add(f'tyre{wx}{s}', quads(lambda a, d: (wx + .33 * np.cos(a), s * (.885 - d), .33 + .33 * np.sin(a)), ring, [0, .22]))
            add(f'rim{wx}{s}', quads(lambda a, r: (wx + r * np.cos(a), s * .90, .33 + r * np.sin(a)), ring, [0, .21]))
        # Mirror, at the foot of the windscreen.
        add(f'mirror{s}', quads(lambda a, y: (.80 + .07 * np.cos(a), s * y, 1.07 + .08 * np.sin(a)), np.linspace(0, 2 * np.pi, 25), [.80, 1.0]))
        add(f'mirror{s}', quads(lambda a, r: (.80 + .07 * r * np.cos(a), s * 1.0, 1.07 + .08 * r * np.sin(a)), np.linspace(0, 2 * np.pi, 25), [0, 1]))
        # Lamps wrap from the end onto the flank.
        end = lambda e, k: (e * (2.215 - .42 * max(0, k - .55) / .45), .36 + (half(2.2) * .98 - .36) * min(1, k / .55))
        for e, z0, z1, n in ((1, .60, .71, 'head'), (-1, .68, .86, 'tail')):
            def lamp(k, v, e=e, z0=z0, z1=z1):
                x, y = end(e, k)
                if k > .55:
                    y = half(x) + .015
                z = z0 + (z1 - z0) * v + (.05 * max(0, k - .55) / .45 if e == 1 else 0)
                return x if k <= .55 else x, s * y, z
            add(f'{n}{s}', quads(lamp, np.linspace(0, 1, 16), [0, 1]))
    ys = np.linspace(-1, 1, 14)
    add('body', quads(lambda x, y: (x, y * half(x) * bulge(belt(x)), belt(x) + .035 * (1 - y * y)), xs, ys))
    add('cabin', quads(lambda u, y: (cabin(1, u)[0], y * .62, cabin(1, u)[2] + .035 * (1 - y * y)), np.linspace(0, 1, 30), ys))
    for e in (1, -1):
        add('body', quads(lambda y, v: (e * 2.2, y * half(2.2) * bulge(.3 + (belt(e * 2.2) - .3) * v), .3 + (belt(e * 2.2) - .3) * v), ys, unit))
        u = 1 if e == 1 else 0
        add('cabin', quads(lambda t, y: (cabin(t, u)[0], y * cabin(t, u)[1], cabin(t, u)[2] + .035 * t * (1 - y * y)), unit, ys))
        add(f'screen{e}', quads(lambda t, y: (cabin(t, u)[0] + e * .012, y * (cabin(t, u)[1] - .07), cabin(t, u)[2] + .035 * t * (1 - y * y)), np.linspace(.08 if e == 1 else .2, .9, 10), ys))
        z0, z1 = (.40, .51) if e == 1 else (.52, .63)
        add(f'plate{e}', quads(lambda y, z: (e * 2.23, y * .26, z), np.linspace(-1, 1, 6), [z0, z1]))
    return out


def draw(az, fill):
    a = np.radians(az)
    look = np.array([np.cos(a), np.sin(a), 0])            # from the car to the camera
    cam = look * (DIST) + np.array([0, 0, EYE])
    fwd = np.array([0, 0, .75]) - cam
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 0, 1]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    faces = []
    for name, q in model():
        # A detail on the side or the end turned away is hidden.
        side = -1 if name.endswith('-1') else 1
        end = name.startswith(('screen', 'plate'))
        lamp = name.startswith(('head', 'tail'))
        to_cam = cam - q.mean(0)
        if name not in ('body', 'cabin') and not name.startswith('mirror'):
            flank = side * to_cam[1] > (.0 if not lamp else -9)
            ahead = side * to_cam[0] > 0 if end else (1 if name.startswith('head') else -1) * to_cam[0] > 0
            if (end and not ahead) or (lamp and not (ahead or (side * to_cam[1] > 0 and abs(q[:, 0]).mean() < 2.2))) or (not end and not lamp and not flank):
                if not name.startswith(('tyre', 'rim')):
                    continue
                name = 'tyre-far'
        r = q - cam
        d = r @ fwd
        faces.append((d.mean(), name, np.c_[r @ right / d, -(r @ up) / d]))
    pts = np.concatenate([f[2] for f in faces])
    lo, hi = pts.min(0), pts.max(0)
    scale = fill * W / (hi[0] - lo[0])
    shift = np.array([W / 2, H * .53]) - scale * (lo + hi) / 2
    names = sorted({f[1] for f in faces})
    ids = np.zeros((H * SS, W * SS), np.uint8)
    # Painted from the farthest: a detail lies on the panel it is drawn over, so it comes forward.
    front = lambda n: 0 if n in ('body', 'cabin', 'tyre-far') else .35 if n.startswith(('tyre', 'glass', 'screen')) else .7
    for _, name, p in sorted(faces, key=lambda f: front(f[1]) - f[0]):
        poly = np.round((p * scale + shift) * SS * 16).astype(np.int32)
        cv2.fillConvexPoly(ids, poly, names.index(name) + 1, cv2.LINE_8, 4)
    return ids, names


def path(mask, keep=.6):
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    mask = cv2.GaussianBlur(mask * 255, (0, 0), 3)
    mask = (mask > 127).astype(np.uint8)
    found, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    d = ''
    for c in found:
        if cv2.contourArea(c) < 40 * SS * SS * .5:
            continue
        c = cv2.approxPolyDP(c, keep * SS * .5, True)[:, 0] / SS
        d += 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in c) + 'Z'
    return d


def main():
    result, sheet = {}, []
    for view, (az, fill) in VIEWS.items():
        ids, names = draw(az, fill)
        part = lambda pick: np.isin(ids, [i + 1 for i, n in enumerate(names) if pick(n)]).astype(np.uint8)
        body = path((ids > 0).astype(np.uint8))
        cab = path(part(lambda n: n in ('cabin',) or n.startswith(('glass', 'screen'))))
        # The foot of the cabin is a clean line from the front only: behind, it runs into the tailgate.
        details = [cab if az <= 90 else ''] + [path(part(lambda n, m=m: n == m or (m.startswith('tyre') and n == m.replace('tyre', 'rim')))) for m in names if m not in ('body', 'cabin', 'tyre-far')]
        result[view] = {'body': body, 'details': ''.join(details)}
        if len(sys.argv) > 1:
            img = np.full((H * 3, W * 3, 3), 60, np.uint8)
            for d, w in ((result[view]['details'], 2), (body, 5)):
                for sub in filter(None, d.split('M')):
                    p = np.array([[float(v) for v in s.split()] for s in sub.rstrip('Z').split('L')])
                    cv2.polylines(img, [np.round(p * 3 * 16).astype(np.int32)], True, (255, 255, 255), w, cv2.LINE_AA, 4)
            sheet.append(img)
    out = Path(__file__).parents[2] / 'src/components/app/guided-shoot-outlines.ts'
    out.write_text('// Written by scripts/marketing/shoot_outlines.py: do not edit by hand. Paths in a 400 × 300 viewBox;\n'
                   "// three-quarter and side views are the car's left side, mirrored for its right side.\n"
                   f'export const OUTLINES = {json.dumps(result, indent=2)} as const\n', encoding='utf8')
    if sheet:
        cv2.imwrite(sys.argv[1], cv2.resize(np.vstack([np.hstack(sheet[:3]), np.hstack(sheet[3:] + [sheet[0] * 0])]), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))
    print({k: len(v['body']) + len(v['details']) for k, v in result.items()})


if __name__ == '__main__':
    main()
