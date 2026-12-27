"""Writes the VirtuAuto logo and icons: python scripts/marketing/brand_logo.py

The mark is a V in two halves, the photo as taken and its render. Colours are DESIGN.md's; the
name is set in the site's own title font (Archivo 75 %, weight 800) and saved as outlines.
Needs fonttools, brotli, cairosvg.
"""
from pathlib import Path

import cairosvg
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
INK, CREAM, ACTION = '#15171A', '#F2EFE6', '#F2A93B'
NAME = 'VirtuAuto'

LEFT = [(74, 108), (176, 108), (251, 352), (251, 408), (178, 408)]
RIGHT = [(512 - x, y) for x, y in LEFT]


def polygon(points, fill):
    return f'<path fill="{fill}" d="M' + 'L'.join(f'{x} {y}' for x, y in points) + 'Z"/>'


def mark(tile, radius=104):
    background = f'<rect width="512" height="512" rx="{radius}" fill="{INK}"/>' if tile else ''
    return background + polygon(LEFT, CREAM) + polygon(RIGHT, ACTION)


def wordmark(name, x, baseline, cap_height, fill):
    font = TTFont(ROOT / 'src/lib/archivo-75-latin.woff2')
    if 'fvar' in font:
        axes = {a.axisTag for a in font['fvar'].axes}
        font = instantiateVariableFont(font, {t: v for t, v in {'wght': 800, 'wdth': 75}.items() if t in axes})
    glyphs, cmap, scale = font.getGlyphSet(), font.getBestCmap(), cap_height / font['OS/2'].sCapHeight
    pen = SVGPathPen(glyphs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
    for char in name:
        glyph = glyphs[cmap[ord(char)]]
        glyph.draw(TransformPen(pen, (scale, 0, 0, -scale, x, baseline)))
        x += glyph.width * scale
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>', x


def svg(body, width, height, x=0, y=0):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {width} {height}" role="img" '
            f'aria-label="{NAME}">{body}</svg>\n')


def main():
    # On paper the mark sits on its ink tile; on ink the tile would vanish, so the V is the name's initial.
    text, end = wordmark(NAME, 600, 430, 348, INK)
    (ROOT / 'public/logo-virtuauto.svg').write_text(svg(mark(True) + text, round(end), 512))
    text, end = wordmark(NAME[1:], 440, 408, 300, CREAM)
    (ROOT / 'public/logo-virtuauto-clair.svg').write_text(svg(mark(False) + text, round(end) - 64, 380, x=64, y=64))

    cairosvg.svg2png(bytestring=svg(mark(True), 512, 512).encode(), write_to=str(ROOT / 'src/app/icon.png'),
                     output_width=512)
    # iOS rounds the corners itself and paints transparent ones black.
    cairosvg.svg2png(bytestring=svg(mark(True, 0), 512, 512).encode(),
                     write_to=str(ROOT / 'src/app/apple-icon.png'), output_width=180)


if __name__ == '__main__':
    main()
