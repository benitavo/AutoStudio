"""The editor's backgrounds seen from each angle of the guided shoot (src/lib/guided-shots.ts).

Each decor is one room, modelled in metres around the place where the car stands, and photographed
from where the dealer stood: same azimuth around the car, 1.30 m high, 5.5 m away, aimed at the
car's middle, a phone's lens. The seven photos of a car therefore show seven sides of one same
place, its walls and floor joints square to the car. No image model is called: it costs nothing.

    pip install bpy numpy pillow          (Python 3.13, Blender 5 as a module)
    python scripts/marketing/decor_views.py <out> [--decor=slug] [--view=id] [--width=1200] [--samples=32]

    --view=cabine: all round, from the driver's cabin, for the photos of the inside. The server cuts from
    it what a photo's own camera would see through the glass (src/lib/outside-view.server.ts).

Writes <out>/<slug>/<view>.png, then the site's files:
    python scripts/marketing/decor_views.py <out> --export
"""
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

# Same ids and azimuths as GUIDED_SHOTS, plus the right side, which imported photos can show.
VIEWS = {
    'avant': 0, 'trois-quarts-avant-gauche': 42, 'profil-gauche': 90, 'trois-quarts-arriere-gauche': 138,
    'arriere': 180, 'trois-quarts-arriere-droit': 222, 'profil-droit': 270, 'trois-quarts-avant-droit': 318,
}
EYE, DIST, AIM = 1.30, 5.5, 0.75
# From the cabin: a full turn, the car's front in the middle, from CABIN_UP to CABIN_DOWN degrees.
CABIN = 'cabine'
CABIN_EYE, CABIN_UP, CABIN_DOWN, CABIN_WIDTH = 1.20, 45, 60, 4096
LENS = 26                       # mm, on a 36 mm wide sensor: a phone's main camera
# The room: the car stands at the origin, its front towards +Y, its left side towards -X.
X0, X1, Y0, Y1 = -8.0, 8.0, -9.0, 9.0


# ── Materials ───────────────────────────────────────────────────────────────
class Nodes:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.bsdf = next(n for n in self.tree.nodes if n.type == 'BSDF_PRINCIPLED')
        self.out = next(n for n in self.tree.nodes if n.type == 'OUTPUT_MATERIAL')

    def add(self, kind, **props):
        n = self.tree.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def link(self, a, b):
        self.tree.links.new(a, b)

    def set(self, **values):
        for k, v in values.items():
            self.bsdf.inputs[k.replace('_', ' ')].default_value = v

    def math(self, op, a, b):
        n = self.add('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.link(v, n.inputs[i])
        return n.outputs[0]

    def position(self, scale=(1, 1, 1), offset=None):
        geo = self.add('ShaderNodeNewGeometry')
        m = self.add('ShaderNodeMapping')
        self.link(geo.outputs['Position'], m.inputs['Vector'])
        m.inputs['Scale'].default_value = scale
        if offset is not None:
            self.link(offset, m.inputs['Location'])
        return m.outputs[0]

    def noise(self, vector, scale, detail=6, rough=.55, distortion=0):
        n = self.add('ShaderNodeTexNoise')
        self.link(vector, n.inputs['Vector'])
        for k, v in (('Scale', scale), ('Detail', detail), ('Roughness', rough), ('Distortion', distortion)):
            n.inputs[k].default_value = v
        return n.outputs[0]

    def ramp(self, fac, *stops):
        n = self.add('ShaderNodeValToRGB')
        while len(n.color_ramp.elements) < len(stops):
            n.color_ramp.elements.new(.5)
        for e, (p, c) in zip(n.color_ramp.elements, stops):
            e.position = p
            e.color = (*c, 1) if isinstance(c, tuple) else (c, c, c, 1)
        self.link(fac, n.inputs[0])
        return n.outputs[0]

    def mix(self, fac, a, b, blend='MIX'):
        n = self.add('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        for i, v in ((0, fac), (6, a), (7, b)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            elif isinstance(v, tuple):
                n.inputs[i].default_value = (*v, 1)
            else:
                self.link(v, n.inputs[i])
        return n.outputs[2]

    def bump(self, height, strength, distance=.01):
        n = self.add('ShaderNodeBump')
        n.inputs['Strength'].default_value = strength
        n.inputs['Distance'].default_value = distance
        self.link(height, n.inputs['Height'])
        self.link(n.outputs[0], self.bsdf.inputs['Normal'])

    def base(self, socket):
        self.link(socket, self.bsdf.inputs['Base Color'])

    def rough(self, socket):
        self.link(socket, self.bsdf.inputs['Roughness'])


def plain(name, color, rough=.5, metal=0.0, mottled=0.0):
    m = Nodes(name)
    m.set(Base_Color=(*color, 1), Roughness=rough, Metallic=metal)
    if mottled:
        n = m.noise(m.position(), .9, 7, .6)
        lo, hi = (tuple(c * k for c in color) for k in (1 - mottled, 1 + mottled))
        m.base(m.ramp(n, (.3, lo), (.7, hi)))
        m.bump(m.noise(m.position(), 14, 8, .65), .12)
    return m.mat


def glow(name, color, strength):
    m = Nodes(name)
    e = m.add('ShaderNodeEmission')
    e.inputs[0].default_value = (*color, 1)
    e.inputs[1].default_value = strength
    m.link(e.outputs[0], m.out.inputs[0])
    return m.mat


def glass():
    """Panes: see-through with a faint reflection, and no shadow, so daylight comes in cleanly."""
    m = Nodes('glass')
    clear, shine, mix, facing = (m.add(k) for k in ('ShaderNodeBsdfTransparent', 'ShaderNodeBsdfGlossy', 'ShaderNodeMixShader', 'ShaderNodeLayerWeight'))
    clear.inputs[0].default_value = (.93, .97, .96, 1)
    shine.inputs['Roughness'].default_value = 0
    path = m.add('ShaderNodeLightPath')
    fresnel = m.math('ADD', m.math('MULTIPLY', m.math('POWER', facing.outputs['Facing'], 5), .8), .045)
    m.link(m.math('MULTIPLY', fresnel, m.math('SUBTRACT', 1, path.outputs['Is Shadow Ray'])), mix.inputs[0])
    m.link(clear.outputs[0], mix.inputs[1])
    m.link(shine.outputs[0], mix.inputs[2])
    m.link(mix.outputs[0], m.out.inputs[0])
    return m.mat


def oak(name, dark, light, grain=(9, 9, .45), rough=.42):
    m = Nodes(name)
    # Each piece of wood is its own object: its random number shifts the grain.
    info = m.add('ShaderNodeObjectInfo')
    shift = m.add('ShaderNodeCombineXYZ')
    for i in range(3):
        m.link(m.math('MULTIPLY', info.outputs['Random'], 37.0 + 11 * i), shift.inputs[i])
    p = m.position(grain, shift.outputs[0])
    rings = m.noise(p, .55, 3, .5, 1.6)
    wave = m.math('FRACT', m.math('MULTIPLY', rings, 9), 0)
    fine = m.noise(m.position((90, 90, 2.2), shift.outputs[0]), 1.2, 6, .7)
    col = m.ramp(wave, (0, dark), (.35, light), (.85, light), (1, dark))
    col = m.mix(.5, col, m.ramp(fine, (.3, dark), (.7, light)))
    tone = m.ramp(info.outputs['Random'], (0, .82), (1, 1.0))
    m.base(m.mix(1, col, tone, 'MULTIPLY'))
    m.set(Roughness=rough)
    m.bump(fine, .08)
    return m.mat


def stone_floor():
    """Large light travertine slabs, polished, fine dark joints running with the car."""
    m = Nodes('stone')
    brick = m.add('ShaderNodeTexBrick', offset=.5, offset_frequency=2)
    # Bricks run along X in the texture: turned so that the slabs run along the car.
    rot = m.add('ShaderNodeMapping')
    rot.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    rot.inputs['Location'].default_value = (.37, .45, 0)
    geo = m.add('ShaderNodeNewGeometry')
    m.link(geo.outputs['Position'], rot.inputs['Vector'])
    m.link(rot.outputs[0], brick.inputs['Vector'])
    for k, v in (('Color1', (0, 0, 0, 1)), ('Color2', (1, 1, 1, 1)), ('Mortar', (.5, .5, .5, 1)), ('Scale', 1),
                 ('Mortar Size', .0022), ('Mortar Smooth', .1), ('Brick Width', 1.8), ('Row Height', .9)):
        brick.inputs[k].default_value = v
    jump = m.add('ShaderNodeCombineXYZ')
    for i in range(3):
        m.link(m.math('MULTIPLY', brick.outputs[0], 23.0 + 7 * i), jump.inputs[i])
    veins = m.noise(m.position((5.5, .45, 1), jump.outputs[0]), 1.3, 9, .62, .7)
    cloud = m.noise(m.position((1, 1, 1), jump.outputs[0]), 1.1, 5, .5)
    col = m.ramp(veins, (.28, (.25, .225, .20)), (.5, (.36, .335, .305)), (.72, (.48, .455, .425)))
    col = m.mix(.35, col, m.ramp(cloud, (.3, (.31, .285, .26)), (.7, (.50, .48, .45))))
    col = m.mix(1, col, m.ramp(brick.outputs[0], (0, .92), (1, 1.0)), 'MULTIPLY')
    m.base(m.mix(brick.outputs[1], col, (.09, .08, .075)))
    m.rough(m.ramp(m.noise(m.position(), 2.3, 7, .6), (.3, .07), (.75, .19)))
    m.set(IOR=1.5)
    return m.mat


def concrete_floor():
    """Waxed concrete: clouded, glossy, sawn joints square to the car."""
    m = Nodes('concrete')
    big = m.noise(m.position((1, .7, 1)), .75, 8, .62, .5)
    small = m.noise(m.position(), 5.5, 9, .7, .3)
    col = m.ramp(big, (.28, (.105, .092, .080)), (.5, (.20, .178, .156)), (.72, (.31, .28, .25)))
    col = m.mix(.4, col, m.ramp(small, (.3, (.12, .105, .09)), (.7, (.28, .255, .23))))
    sep = m.add('ShaderNodeSeparateXYZ')
    m.link(m.position(), sep.inputs[0])
    line = None
    for axis, step, shift in ((0, 4.6, 2.3), (1, 4.6, 2.3)):
        d = m.math('ABSOLUTE', m.math('SUBTRACT', m.math('FRACT', m.math('ADD', m.math('DIVIDE', sep.outputs[axis], step), 20 + shift / step), 0), .5), 0)
        near = m.math('GREATER_THAN', d, .5 - .0025 / step)
        line = near if line is None else m.math('MAXIMUM', line, near)
    m.base(m.mix(line, col, (.02, .018, .016)))
    m.rough(m.ramp(m.noise(m.position(), 1.6, 9, .68, .4), (.3, .10), (.72, .30)))
    m.bump(small, .02)
    return m.mat


def slab_floor(name, lo, hi, r0, r1, joints=None):
    m = Nodes(name)
    m.base(m.ramp(m.noise(m.position(), .9, 9, .68, .4), (.3, lo), (.7, hi)))
    m.rough(m.ramp(m.noise(m.position((1, .8, 1)), 1.9, 9, .7, .5), (.3, r0), (.72, r1)))
    m.bump(m.noise(m.position(), 60, 5, .6), .03, .004)
    return m.mat


# ── Shapes ──────────────────────────────────────────────────────────────────
def mesh(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    me.materials.append(mat)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def box(x0, x1, y0, y1, z0, z1, mat, bevel=0.0):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    ob = mesh('box', v, f, mat)
    if bevel:
        b = ob.modifiers.new('bevel', 'BEVEL')
        b.width, b.segments = bevel, 2
    return ob


def quad(points, mat):
    return mesh('quad', points, [(0, 1, 2, 3)], mat)


def area(loc, size, power, color, towards=(0, 0, -1), seen=False):
    d = bpy.data.lights.new('area', 'AREA')
    d.shape, d.size, d.size_y = 'RECTANGLE', *size
    d.energy, d.color = power, color
    ob = bpy.data.objects.new('area', d)
    ob.location = loc
    ob.rotation_euler = Vector(towards).to_track_quat('-Z', 'Y').to_euler()
    ob.visible_camera = ob.visible_glossy = seen
    bpy.context.collection.objects.link(ob)
    return ob


def spot(loc, towards, power, color, angle=60, blend=.8, radius=.03):
    d = bpy.data.lights.new('spot', 'SPOT')
    d.energy, d.color, d.spot_size, d.spot_blend, d.shadow_soft_size = power, color, math.radians(angle), blend, radius
    ob = bpy.data.objects.new('spot', d)
    ob.location = loc
    ob.rotation_euler = Vector(towards).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(ob)


class Side:
    """A wall as (u along it, d in from it, z): the same code dresses any of the four sides."""

    def __init__(self, which):
        self.which = which

    def box(self, u0, u1, d0, d1, z0, z1, mat, bevel=0.0):
        w = self.which
        if w == '-x':
            return box(X0 + d0, X0 + d1, u0, u1, z0, z1, mat, bevel)
        if w == '+x':
            return box(X1 - d1, X1 - d0, u0, u1, z0, z1, mat, bevel)
        if w == '-y':
            return box(u0, u1, Y0 + d0, Y0 + d1, z0, z1, mat, bevel)
        return box(u0, u1, Y1 - d1, Y1 - d0, z0, z1, mat, bevel)

    def at(self, u, d, z):
        return {'-x': (X0 + d, u, z), '+x': (X1 - d, u, z), '-y': (u, Y0 + d, z), '+y': (u, Y1 - d, z)}[self.which]

    def inward(self):
        return {'-x': (1, 0, 0), '+x': (-1, 0, 0), '-y': (0, 1, 0), '+y': (0, -1, 0)}[self.which]


def glazing(side, u0, u1, z1, step, frame, pane, bar=None, depth=.14, width=.06):
    n = max(1, round((u1 - u0) / step))
    for i in range(n + 1):
        u = u0 + (u1 - u0) * i / n
        side.box(u - width / 2, u + width / 2, -.02, depth, 0, z1, frame, .004)
    side.box(u0, u1, -.02, depth, 0, .07, frame, .004)
    side.box(u0, u1, -.02, depth, z1 - .09, z1, frame, .004)
    if bar:
        side.box(u0, u1, 0, depth - .02, bar - .04, bar + .04, frame, .004)
    # One sheet, facing in: a pane with a thickness would trap the light seen at a slant.
    quad([side.at(u, .05, z) for u, z in ((u0, .07), (u1, .07), (u1, z1 - .09), (u0, z1 - .09))], pane)


def cove(x0, x1, y0, y1, z, led, trim, w=.28):
    """LED strip hidden round a coffer's edge: lights the coffer above it."""
    for a in ((x0, x1, y0 - w, y0 - w + .06), (x0, x1, y1 + w - .06, y1 + w), (x0 - w, x0 - w + .06, y0, y1), (x1 + w - .06, x1 + w, y0, y1)):
        box(*a, z + .05, z + .08, led)


def ceiling(z, mat, hole=None, rise=.42):
    """Flat ceiling, with an optional raised coffer."""
    if not hole:
        box(X0 - .3, X1 + .3, Y0 - .3, Y1 + .3, z, z + .2, mat)
        return
    x0, x1, y0, y1 = hole
    w = .32
    for a in ((X0 - .3, X1 + .3, Y0 - .3, y0), (X0 - .3, X1 + .3, y1, Y1 + .3), (X0 - .3, x0, y0, y1), (x1, X1 + .3, y0, y1)):
        box(*a, z, z + .04, mat)
    box(x0 - w, x1 + w, y0 - w, y1 + w, z + rise, z + rise + .1, mat)
    for a in ((x0 - w - .05, x0 - w, y0 - w, y1 + w), (x1 + w, x1 + w + .05, y0 - w, y1 + w), (x0 - w, x1 + w, y0 - w - .05, y0 - w), (x0 - w, x1 + w, y1 + w, y1 + w + .05)):
        box(*a, z, z + rise + .05, mat)


# ── What the windows look onto ──────────────────────────────────────────────
def skyline(seed, w=4096, h=1024):
    """Tree line as coverage (0 sky, 1 foliage), feathered crowns and thin branches."""
    rng = np.random.default_rng(seed)
    cover = np.zeros((h, w), np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    for _ in range(120):
        cx, base = rng.uniform(0, w), h * rng.uniform(.80, .86)
        tall = h * rng.choice([rng.uniform(.05, .10), rng.uniform(.11, .21)], p=[.65, .35])
        for _ in range(int(26 + tall / 5)):
            px, py = cx + rng.normal(0, tall * .26), base - tall * rng.uniform(.25, 1)
            r = tall * rng.uniform(.05, .16)
            x0, x1, y0, y1 = int(max(0, px - 2 * r)), int(min(w, px + 2 * r)), int(max(0, py - 2 * r)), int(min(h, py + 2 * r))
            if x1 <= x0 or y1 <= y0:
                continue
            d = np.hypot(xx[y0:y1, x0:x1] - px, yy[y0:y1, x0:x1] - py) / r
            d += rng.normal(0, .22, d.shape)
            cover[y0:y1, x0:x1] = np.maximum(cover[y0:y1, x0:x1], np.clip((1.15 - d) * 3, 0, 1))
        t = max(2, int(tall * .012))
        cover[int(base - tall * .6):int(base) + 20, max(0, int(cx) - t):int(cx) + t] = 1
    # A hedge closes the view under the crowns.
    low = sum(np.interp(np.arange(w), np.linspace(0, w, n), rng.uniform(-1, 1, n)) * a for n, a in ((40, .03), (170, .014), (900, .007)))
    cover[yy > h * (.755 + low)] = 1
    return cover


def backdrop(kind, seed):
    """A curved picture standing outside, lit by itself, a little out of focus."""
    h, w = 1024, 4096
    cover = skyline(seed)
    k = np.linspace(0, 1, h, dtype=np.float32)[:, None]        # 0 top, .82 horizon
    stops = {
        'day': ([0, .5, .82], [(.80, .88, .97), (.92, .95, .98), (1, .99, .96)], (.13, .15, .07), (.46, .45, .40), .16),
        'dusk': ([0, .35, .6, .75, .82], [(.03, .13, .60), (.06, .22, .78), (.24, .30, .72), (.72, .38, .50), (.95, .46, .32)], (.0015, .0026, .004), (.004, .006, .009), 0),
    }[kind]
    sky = np.stack([np.interp(k[:, 0], stops[0], [c[i] for c in stops[1]]) for i in range(3)], -1)[:, None, :].repeat(w, 1)
    tree, ground, haze = np.array(stops[2]), np.array(stops[3]), stops[4]
    # Foliage in light and shade.
    rng = np.random.default_rng(seed + 1)
    leaf = sum(np.kron(rng.uniform(-1, 1, (h // c, w // c)), np.ones((c, c))) * a for c, a in ((64, .22), (32, .22), (16, .2), (8, .2)))
    img = sky * (1 - cover[..., None] * (1 - haze)) + tree * (1 + leaf[..., None]) * cover[..., None] * (1 - haze)
    img[int(h * .86):] = ground
    # Wide-aperture softness: the garden never competes with the car.
    blur = 9 if kind == 'day' else 5
    for axis in (0, 1):
        img = sum(np.roll(img, s, axis) for s in range(-blur, blur + 1)) / (2 * blur + 1)
    im = bpy.data.images.new(f'backdrop-{kind}', w, h, float_buffer=True)
    im.colorspace_settings.name = 'Linear Rec.709'
    im.pixels.foreach_set(np.concatenate([img[::-1], np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    m = Nodes('backdrop')
    tex, e = m.add('ShaderNodeTexImage'), m.add('ShaderNodeEmission')
    tex.image = im
    e.inputs[1].default_value = {'day': 2.6, 'dusk': 3.2}[kind]
    m.link(tex.outputs[0], e.inputs[0])
    m.link(e.outputs[0], m.out.inputs[0])
    # An arc 26 m around the room, its horizon at eye height.
    n, r, tall = 96, 26, 22
    vs, fs, uv = [], [], []
    for i in range(n + 1):
        a = 2 * math.pi * i / n
        z0 = EYE - tall * .18
        vs += [(r * math.cos(a), r * math.sin(a), z0), (r * math.cos(a), r * math.sin(a), z0 + tall)]
    for i in range(n):
        fs.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
        uv += [(i / n * 2, 0), ((i + 1) / n * 2, 0), ((i + 1) / n * 2, 1), (i / n * 2, 1)]
    ob = mesh('backdrop', vs, fs, m.mat)
    layer = ob.data.uv_layers.new()
    for i, c in enumerate(uv):
        layer.data[i].uv = c
    ob.visible_shadow = False
    terrace = plain('terrace', (.55, .54, .51) if kind == 'day' else (.02, .02, .024), .7, 0, .15)
    box(-26, 26, -26, 26, -.25, -.12, terrace)


# ── The four decors ─────────────────────────────────────────────────────────
def showroom_lumiere():
    H = 4.1
    white = plain('white', (.80, .795, .78), .6)
    metal, pane = plain('metal', (.55, .56, .57), .35, .6), glass()
    dark = plain('plinth', (.06, .06, .06), .5)
    wood = oak('oak', (.25, .112, .036), (.42, .205, .075))
    led = glow('led', (1, .93, .82), 9)
    warm = glow('warm', (1, .74, .46), 7)
    box(X0 - .3, X1 + .3, Y0 - .3, Y1 + .3, -.12, 0, stone_floor())
    ceiling(H, white)
    # Light lines along the car's length, and rows of small downlights.
    for x in (-2.6, 2.6):
        box(x - .035, x + .035, Y0 + 1, Y1 - 1, H - .006, H + .01, led)
    rim, lens = plain('rim', (.8, .8, .8), .3, .8), glow('lens', (1, .9, .75), 14)
    for x in (-5.4, 0, 5.4):
        for y in range(-7, 8, 2):
            bpy.ops.mesh.primitive_cylinder_add(radius=.075, depth=.012, location=(x, y, H - .004), vertices=40)
            bpy.context.object.data.materials.append(rim)
            bpy.ops.mesh.primitive_cylinder_add(radius=.052, depth=.012, location=(x, y, H - .008), vertices=40)
            bpy.context.object.data.materials.append(lens)

    def panels(side, u0, u1, z1, width=1.2):
        n = round((u1 - u0) / width)
        w = (u1 - u0) / n
        side.box(u0 + .02, u1 - .02, 0, .16, 0, .09, dark)
        side.box(u0 + .01, u1 - .01, 0, .17, .09, z1 - .01, dark)
        for i in range(n):
            side.box(u0 + i * w + .003, u0 + (i + 1) * w - .003, 0, .20, .09, z1, wood, .002)
        side.box(u0 + .05, u1 - .05, .05, .10, z1 + .002, z1 + .012, warm)

    # Left of the car: glass from floor to ceiling, white posts.
    s = Side('-x')
    for a, b in ((Y0, -3.2), (-2.8, 2.8), (3.2, Y1)):
        glazing(s, a, b, H, 1.45, metal, pane)
    for u in (-3.0, 3.0):
        s.box(u - .2, u + .2, -.05, .42, 0, H, white, .006)
    # Right: a long oak wall between two white returns.
    s = Side('+x')
    s.box(Y0, Y1, -.3, 0, 0, H, white)
    panels(s, -6, 6, 2.55)
    # The two ends: oak, then a window by the glass side.
    for w in ('-y', '+y'):
        glazing(Side(w), X0, -4.2, H, 1.9, metal, pane)
    s = Side('-y')
    s.box(-4.2, X1, -.3, 0, 0, H, white)
    panels(s, -3.4, 5.0, 2.55)
    # The end seen behind the car's front: two glazed offices beside a full-height oak wall.
    s = Side('+y')
    s.box(-4.2, X1, -.3, 0, 2.6, H, white)
    for a, b in ((-4.2, -3.8), (3.7, 4.2), (7.6, X1)):
        s.box(a, b, -.3, 0, 0, 2.6, white)
    panels(s, -3.8, .4, 2.55)
    s.box(-3.8, .4, -.3, 0, 0, 2.6, white)
    for a, b in ((.4, 3.7), (4.2, 7.6)):
        s.box(a - .3, b + .3, -3.6, -3.5, 0, 2.7, white)
        s.box(a - .1, a, -3.6, -.3, 0, 2.7, white)
        s.box(b, b + .1, -3.6, -.3, 0, 2.7, white)
        s.box(a, b, -3.6, -.3, 2.6, 2.7, white)
        s.box(a, b, -3.6, 0, -.1, .002, plain('carpet', (.16, .155, .15), .9))
        s.box(a + .3, b - .3, -3.5, -3.42, .7, 1.9, wood)
        glazing(s, a, b, 2.6, 1.1, dark, pane, depth=.05, width=.035)
        area(s.at((a + b) / 2, -1.9, 2.55), (2.4, 2.4), 55, (1, .86, .68))
    # A warm slot washes the top of the long wall.
    box(X1 - .30, X1 - .26, -8.6, 8.6, H - .004, H + .01, warm)
    area((X1 - .28, 0, H - .03), (.05, 17), 70, (1, .80, .58), (.25, 0, -1))
    backdrop('day', 3)
    area((X0 - .4, 0, 2.4), (18, 4), 1000, (.93, .97, 1), (1, 0, -.12))
    area((-6.1, Y0 - .4, 2.2), (3.6, 4), 160, (.95, .98, 1), (0, 1, 0))
    area((-6.1, Y1 + .4, 2.2), (3.6, 4), 160, (.95, .98, 1), (0, -1, 0))
    area((0, 0, H - .05), (13, 15), 120, (1, .965, .92))
    return .35


def showroom_nuit():
    H = 4.4
    plaster = plain('plaster', (.085, .077, .070), .7, 0, .22)
    taupe = plain('taupe', (.36, .31, .26), .7)
    frame, pane = plain('frame', (.018, .017, .017), .4, .3), glass()
    walnut = oak('walnut', (.105, .042, .020), (.23, .100, .048), (14, 14, .5), .45)
    led = glow('led', (1, .62, .30), 30)
    strip = glow('strip', (1, .55, .22), 9)
    backing = plain('backing', (.02, .012, .009), .8)
    box(X0 - .3, X1 + .3, Y0 - .3, Y1 + .3, -.12, 0, concrete_floor())

    def slats(side, u0, u1):
        side.box(u0, u1, 0, .10, .12, H, backing)
        n = round((u1 - u0) * 10)
        for i in range(n):
            u = u0 + (u1 - u0) * (i + .5) / n
            side.box(u - .032, u + .032, .10, .17, .14, H - .16, walnut, .003)
        side.box(u0, u1, .02, .07, .05, .08, strip)
        side.box(u0, u1, .22, .25, H - .05, H - .02, strip)

    # Two coffers in line above the car, edged with light.
    for hole in ((-3.6, 3.6, -7.2, 7.2),):
        ceiling(H, taupe, hole)
        cove(*hole, H, led, taupe)
    lens = glow('lens', (1, .78, .5), 40)
    black = plain('track', (.012, .012, .012), .5)
    for y in (-3.6, 0, 3.6):
        box(-3.0, 3.0, y - .03, y + .03, H + .26, H + .32, black)
        for x in (-2.2, 2.2):
            for dx in (-.09, .09):
                bpy.ops.mesh.primitive_cylinder_add(radius=.035, depth=.05, location=(x + dx, y, H + .24), vertices=24)
                bpy.context.object.data.materials.append(lens)
            spot((x, y, H + .18), (0, 0, -1), 420, (1, .80, .60), 95, 1)
    # Left of the car: tall dark windows on the evening sky.
    s = Side('-x')
    for a, b in ((Y0, -3.3), (-2.7, 2.7), (3.3, Y1)):
        glazing(s, a, b, H, 1.8, frame, pane, bar=2.75, depth=.18, width=.08)
    for u in (-3.0, 3.0):
        s.box(u - .3, u + .3, -.05, .45, 0, H, plaster, .006)
    # Right: walnut slats, lit from their foot and their top.
    s = Side('+x')
    s.box(Y0, Y1, -.3, 0, 0, H, plaster)
    slats(s, -6.2, 6.2)
    for y in (-5, -2.5, 0, 2.5, 5):
        spot((X1 - 1.9, y, H - .02), (.62, 0, -1), 330, (1, .76, .52), 80, 1)
    for u in (-7.6, 7.6):
        spot(s.at(u, .22, .03), (-.18, 0, 1), 90, (1, .74, .48), 70, 1)
    # The two ends: dark plaster washed from the floor, a window by the glass side.
    for w in ('-y', '+y'):
        s = Side(w)
        s.box(-4.2, X1, -.3, 0, 0, H, plaster)
        s.box(-4.2, X1, 0, .02, 0, .12, frame)
        glazing(s, X0, -4.2, H, 1.9, frame, pane, bar=2.75, depth=.18, width=.08)
        # The end seen behind the car's front also has its walnut screen.
        if w == '+y':
            slats(s, -1.9, 3.1)
        for u in ((-3.0, -.9, 1.2, 3.3, 5.4, 7.2) if w == '-y' else (-3.2, 4.2, 5.8, 7.3)):
            x, y, z = s.at(u, .26, .02)
            bpy.ops.mesh.primitive_cylinder_add(radius=.05, depth=.03, location=(x, y, 0), vertices=32)
            bpy.context.object.data.materials.append(lens)
            i = s.inward()
            spot((x, y, z + .02), (-i[0] * .16, -i[1] * .16, 1), 120, (1, .76, .50), 72, 1)
    backdrop('dusk', 11)
    area((X0 - .3, 0, 2.4), (17, 4), 260, (.35, .52, 1), (1, 0, -.1))
    return .75


def cyclorama(mat, inset, high, radius, corner):
    """Floor, cove and wall in one surface all round: profile swept along a rounded rectangle."""
    x1, y1 = X1 - inset, Y1 - inset
    ring = []
    for cx, cy, a0 in ((x1 - corner, y1 - corner, 0), (-x1 + corner, y1 - corner, 90), (-x1 + corner, -y1 + corner, 180), (x1 - corner, -y1 + corner, 270)):
        for i in range(25):
            a = math.radians(a0 + 90 * i / 24)
            ring.append((cx, cy, math.cos(a), math.sin(a)))
    prof = [(radius * (1 - math.sin(t)), radius * (1 - math.cos(t))) for t in np.linspace(0, math.pi / 2, 25)] + [(0, high)]
    vs = [(cx + nx * (corner - d), cy + ny * (corner - d), z) for d, z in prof for cx, cy, nx, ny in ring]
    n = len(ring)
    fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)]
    fs.append(tuple(range(n)))
    ob = mesh('cyclorama', vs, fs, mat, True)
    ob.data.polygons[-1].use_smooth = False
    return ob


def softbox(z, wide, long, strength, frame, tone=(1, 1, 1), lip=.05):
    """The great light over the car, its length along the car's."""
    m = Nodes('diffuser')
    e = m.add('ShaderNodeEmission')
    # Stretched cloth is never perfectly even.
    m.link(m.ramp(m.noise(m.position((.5, .35, 1)), 1, 3, .5), (.3, tuple(c * .86 for c in tone)), (.7, tone)), e.inputs[0])
    e.inputs[1].default_value = strength
    m.link(e.outputs[0], m.out.inputs[0])
    x, y = wide / 2, long / 2
    quad([(-x, -y, z), (-x, y, z), (x, y, z), (x, -y, z)], m.mat)
    for a in ((-x - lip, -x, -y - lip, y + lip), (x, x + lip, -y - lip, y + lip), (-x, x, -y - lip, -y), (-x, x, y, y + lip)):
        box(*a, z - .03, z + .05, frame, .01)
    return x, y


def studio_blanc():
    white = slab_floor('cyc', (.70, .70, .70), (.76, .76, .76), .42, .62)
    cyclorama(white, 0, 5.2, 1.3, 2.6)
    alu, black = plain('alu', (.6, .6, .61), .35, .9), plain('black', (.012, .012, .013), .9)
    box(X0 - 2, X1 + 2, Y0 - 2, Y1 + 2, 7.5, 7.6, black)
    x, y = softbox(3.9, 5.0, 8.2, 3.6, alu)
    for sx in (-x - .1, x + .1):
        for z in (4.12, 4.42):
            box(sx - .025, sx + .025, -y - .3, y + .3, z, z + .05, alu)
        for i in range(24):
            yy = -y + (i + .5) * 2 * y / 24
            box(sx - .012, sx + .012, yy - .012, yy + .012, 4.14, 4.45, alu)
        for yy in (-y, y):
            box(sx - .006, sx + .006, yy - .006, yy + .006, 4.4, 7.5, black)
    area((0, 0, 5.1), (15, 17), 900, (1, 1, 1))
    return -.1


def studio_noir():
    cloth = slab_floor('backdrop', (.034, .035, .039), (.044, .045, .050), .5, .7)
    cyclorama(cloth, 0, 6.2, 1.0, 1.6)
    floor = slab_floor('gloss', (.006, .006, .007), (.013, .013, .015), .07, .22)
    box(-5.2, 5.2, -6.6, 6.6, -.02, .006, floor)
    rod = plain('rod', (.02, .02, .02), .5, .5)
    x, y = softbox(3.65, 3.0, 7.0, 3.4, rod, (1, .965, .94))
    box(-x - .1, x + .1, -y - .1, y + .1, 3.72, 4.5, plain('black', (.004, .004, .004), .9))
    # A low wash on the backdrop all round, so the car's outline stands out from the black.
    for s in map(Side, ('-x', '+x', '-y', '+y')):
        i = s.inward()
        long = 14 if s.which[1] == 'x' else 12
        area(s.at(0, 2.2, 5.6), (long, .3) if s.which[1] == 'y' else (.3, long), 170, (.86, .90, 1), (-i[0] * .55, -i[1] * .55, -1))
    return .9


DECORS = {'showroom-lumiere': showroom_lumiere, 'studio-noir': studio_noir, 'studio-blanc': studio_blanc, 'showroom-nuit': showroom_nuit}


def shoot_cabin(scene, ob, file):
    cam, r = ob.data, scene.render
    cam.type, cam.panorama_type = 'PANO', 'EQUIRECTANGULAR'
    ob.location, ob.rotation_euler = (0, 0, CABIN_EYE), (math.pi / 2, 0, 0)
    before = r.resolution_x, r.resolution_y
    r.resolution_x, r.resolution_y = CABIN_WIDTH, CABIN_WIDTH // 2
    r.use_border = r.use_crop_to_border = True
    r.border_min_x, r.border_max_x = 0, 1
    r.border_min_y, r.border_max_y = (90 - CABIN_DOWN) / 180, (90 + CABIN_UP) / 180
    r.filepath = str(file)
    bpy.ops.render.render(write_still=True)
    print('done', file, flush=True)
    r.use_border, cam.type = False, 'PERSP'
    r.resolution_x, r.resolution_y = before


def shoot(out, slug, views, width, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(1)
    scene = bpy.context.scene
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs[1].default_value = 0
    exposure = DECORS[slug]()
    scene.render.engine = 'CYCLES'
    c = scene.cycles
    c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, .03
    c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transparent_max_bounces = 8, 5, 4, 12
    c.sample_clamp_indirect, c.caustics_reflective, c.caustics_refractive = 6, False, False
    scene.render.use_persistent_data = True
    scene.render.resolution_x, scene.render.resolution_y = width, width * 3 // 4
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = exposure
    cam = bpy.data.cameras.new('phone')
    cam.lens, cam.sensor_width, cam.clip_start = LENS, 36, .05
    ob = bpy.data.objects.new('phone', cam)
    bpy.context.collection.objects.link(ob)
    scene.camera = ob
    for view in views:
        if view == CABIN:
            shoot_cabin(scene, ob, Path(out).resolve() / slug / f'{view}.png')
            continue
        a = math.radians(VIEWS[view])
        ob.location = (-DIST * math.sin(a), DIST * math.cos(a), EYE)
        ob.rotation_euler = (Vector((0, 0, AIM)) - ob.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(Path(out).resolve() / slug / f'{view}.png')
        bpy.ops.render.render(write_still=True)
        print('done', slug, view, flush=True)


def export(out):
    from PIL import Image
    site = Path(__file__).resolve().parents[2] / 'public/background/angles'
    for f in sorted(Path(out).glob('*/*.png')):
        dst = site / f.parent.name / f'{f.stem}.jpg'
        dst.parent.mkdir(parents=True, exist_ok=True)
        Image.open(f).convert('RGB').save(dst, quality=88, progressive=True)


if __name__ == '__main__':
    if '--export' in sys.argv:
        export(next(a for a in sys.argv[1:] if not a.startswith('--')))
        sys.exit()
    opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--'))
    target = next(a for a in sys.argv[1:] if not a.startswith('--'))
    for name in ([opts['decor']] if 'decor' in opts else DECORS):
        shoot(target, name, opts['view'].split(',') if 'view' in opts else list(VIEWS), int(opts.get('width', 1200)), int(opts.get('samples', 32)))
