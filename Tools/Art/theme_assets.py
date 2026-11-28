"""Props for the Toy Room, Ice Kingdom, Beach Water Park and Steam Gear Factory maps.
Run inside Blender 4.2+ (blender --background --python Tools/Art/theme_assets.py), or exec() it.
Exports Tools/Art/FBX/SM_<Theme>*.fbx; then run Tools/ImportArt.bat.

All sizes are metres and match the gameplay collision in Source/BuildAndShoot/BASArenaThemes.cpp.

2026-11-28: look upgraded after Tools/Art/Refs/map_<Theme>.png (original art direction; no real-brand shapes or
logos). Gameplay sizes unchanged; new props (cars, huts, rocks, tanks...) are decoration placed outside the play area.
"""
import math, random, os, bmesh
ART = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"D:\Documents\ThorWorkSpace\Build and shoot\Tools\Art"
exec(open(os.path.join(ART, "candy_lib.py"), encoding="utf-8").read())
OUT = os.path.join(ART, "FBX")
os.makedirs(OUT, exist_ok=True)

clear_scene()
C = collection("Themes")
ASSETS = {}
slot = [0]


def done(name, parts):
    ob = join(name, parts)
    ob.location = ((slot[0] % 8) * 16.0, (slot[0] // 8) * 16.0, 0)
    slot[0] += 1
    ASSETS[name] = ob
    return ob


def mix(a, b, t):
    ca, cb = srgb(a), srgb(b)
    return '#%02x%02x%02x' % tuple(int(round((ca[i] * (1 - t) + cb[i] * t) * 255)) for i in range(3))


def gear(name, r_root, r_tip, teeth, thick, z0, color, hole=0.0):
    """Flat gear lying on XY, from z0 to z0+thick."""
    bm = bmesh.new()
    pts = []
    for i in range(teeth):
        a0 = 2 * math.pi * i / teeth
        step = 2 * math.pi / teeth
        for f, r in ((0.0, r_root), (0.12, r_root), (0.22, r_tip), (0.48, r_tip), (0.58, r_root), (0.88, r_root)):
            a = a0 + f * step
            pts.append((r * math.cos(a), r * math.sin(a)))
    bot = [bm.verts.new((x, y, z0)) for x, y in pts]
    top = [bm.verts.new((x, y, z0 + thick)) for x, y in pts]
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    ob = _obj_from_bm(bm, name, C)
    bevel(ob, min(0.04, thick * 0.2), 2)
    return paint(ob, color)


def stripes_box(name, size, center, colors, axis=0, n=8, radius=0.05):
    """Box made of n equal slabs alternating colours along an axis."""
    parts = []
    for i in range(n):
        s = list(size)
        s[axis] = size[axis] / n
        c = list(center)
        c[axis] = center[axis] - size[axis] / 2 + s[axis] * (i + 0.5)
        parts.append(rbox(name, C, tuple(s), tuple(c), radius, colors[i % len(colors)], segments=2))
    return parts


def courses_shell(parts, sx, sy, z0, z1, ch, blen, color_fn, depth=0.5, gap=0.035, rng=None, core=None):
    """Brick / block courses on the four sides of a box (centre 0,0) from z0 to z1. Seams show the core colour."""
    if core:
        parts.append(box("core", C, (sx - 0.06, sy - 0.06, z1 - z0 - 0.02), (0, 0, (z0 + z1) / 2), core))
    n = max(1, int(round((z1 - z0) / ch)))
    h = (z1 - z0) / n
    for k in range(n):
        zc = z0 + h * (k + 0.5)
        for axis in (0, 1):  # bricks along X (on the +-Y faces), then along Y (on the +-X faces, between the corners)
            L = sx if axis == 0 else sy - 2 * depth
            if L <= 0.05:
                continue
            off = (k % 2) * blen / 2
            t = -L / 2 - off
            while t < L / 2 - 1e-6:
                a0, a1 = max(t, -L / 2), min(t + blen, L / 2)
                if a1 - a0 > 0.08:
                    for s in (-1, 1):
                        col = color_fn(rng)
                        mid = (a0 + a1) / 2
                        if axis == 0:
                            parts.append(box("brick", C, (a1 - a0 - gap, depth - gap, h - gap), (mid, s * (sy / 2 - depth / 2), zc), col))
                        else:
                            parts.append(box("brick", C, (depth - gap, a1 - a0 - gap, h - gap), (s * (sx / 2 - depth / 2), mid, zc), col))
                t += blen


# =====================================================================================
# TOY ROOM  (ref: Tools/Art/Refs/map_Toy.png - primary-colour play mat, crayon fence, studded bricks, wooden blocks)
# =====================================================================================
T = dict(red='#ef5350', blue='#4a86d8', yellow='#ffcd3c', green='#4cb35f', orange='#ff9638', purple='#9a72e0',
         wood='#e8b77e', woodd='#c98f55', white='#ffffff', pink='#ff8fc7', teal='#3fd0c9', brown='#a86b3c', black='#33363b',
         cream='#f7ecd9', cream2='#efdfc4', sky='#cfe9ff')
BRICKS = [T['red'], T['blue'], T['yellow'], T['green'], T['orange'], T['purple']]
CRAYONS = [T['red'], T['orange'], T['yellow'], T['green'], T['teal'], T['blue'], T['purple'], T['pink'], '#8d5a3b', T['green']]


def studs(parts, sx, sy, z, color, pitch=1.0, r=0.3, h=0.08, cx=0.0, cy=0.0):
    nx, ny = max(1, int(round(sx / pitch))), max(1, int(round(sy / pitch)))
    for i in range(nx):
        for j in range(ny):
            x = cx - sx / 2 + sx * (i + 0.5) / nx
            y = cy - sy / 2 + sy * (j + 0.5) / ny
            c = color(i, j) if callable(color) else color
            parts.append(cyl("stud", C, r, h, (x, y, z + h / 2), c, verts=40))


def crayon(parts, x, y, r, h, color, label_z=(1.0, 2.8)):
    light = mix(color, '#ffffff', 0.3)
    parts.append(cyl("body", C, r, h - h * 0.15, (x, y, (h - h * 0.15) / 2), color, verts=30))
    parts.append(cyl("label", C, r * 1.05, label_z[1] - label_z[0], (x, y, sum(label_z) / 2), light, verts=30))
    for z in label_z:
        parts.append(cyl("band", C, r * 1.08, h * 0.022, (x, y, z), mix(color, '#000000', 0.45), verts=30))
    parts.append(cyl("tip", C, r, h * 0.15, (x, y, h - h * 0.075), color, verts=30, radius2=r * 0.3))


def toy_tile():
    # foam puzzle mat: white (tinted per instance), puzzle tabs on two sides
    parts = [rbox("mat", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.1, T['white'])]
    for k in (-1, 1):
        parts.append(cyl("tab", C, 0.35, 0.5, (2.48, k * 1.2, -0.25), T['white'], verts=40, bevel_r=0.08))
        parts.append(cyl("tab", C, 0.35, 0.5, (k * 1.2, 2.48, -0.25), T['white'], verts=40, bevel_r=0.08))
    return done("SM_ToyTile", parts)


def toy_fence():
    # a row of giant crayons on a wooden board: 10 per 5 m segment, heights vary
    rng = random.Random(1)
    parts = [rbox("board", C, (1.05, 5.0, 0.35), (0, 0, 0.175), 0.06, T['woodd'])]
    for i in range(10):
        y = -2.25 + i * 0.5
        crayon(parts, 0, y, 0.24, rng.uniform(3.6, 4.15), CRAYONS[i], label_z=(1.1, 2.7))
    return done("SM_ToyFence", parts)


def toy_block(name, size, color, seed):
    """Stacked studded toy bricks (generic studs, no logo). Mostly `color`, some mixed colours."""
    rng = random.Random(seed)
    pick = lambda r: color if r.random() < 0.55 else r.choice(BRICKS)
    parts = []
    sx, sy, sz = size
    courses_shell(parts, sx, sy, 0.0, sz - 0.25, 0.5, 2.0, pick, depth=0.5, rng=rng, core=mix(color, '#000000', 0.35))
    # top layer: 2 x 1 m bricks covering the whole top, each with its own colour and studs
    nx, ny = int(round(sx / 2.0)) or 1, int(round(sy / 1.0)) or 1
    bw, bd = sx / nx, sy / ny
    for i in range(nx):
        for j in range(ny):
            col = pick(rng)
            x, y = -sx / 2 + bw * (i + 0.5), -sy / 2 + bd * (j + 0.5)
            parts.append(box("top", C, (bw - 0.035, bd - 0.035, 0.25), (x, y, sz - 0.125), col))
            studs(parts, bw, bd, sz, col, pitch=1.0, cx=x, cy=y)
    return done(name, parts)


def toy_single_brick(name, color):
    parts = [rbox("body", C, (2.0, 1.0, 1.0), (0, 0, 0.5), 0.05, color)]
    studs(parts, 2.0, 1.0, 1.0, color, pitch=1.0)
    return done(name, parts)


def toy_ramp(name, length, width, height, color):
    parts = [wedge("slide", C, length, width - 0.3, height, color, radius=0.06)]
    for side in (-1, 1):
        r = wedge("rail", C, length, 0.22, height + 0.25, T['red'], radius=0.09)
        transform(r, loc=(0, side * (width / 2 - 0.11), 0))
        parts.append(r)
    return done(name, parts)


def toy_cube(name, panel):
    parts = [rbox("cube", C, (1.0, 1.0, 1.0), (0, 0, 0.5), 0.08, T['wood'])]
    for ax in range(3):
        for s in (-1, 1):
            size = [0.72, 0.72, 0.72]
            size[ax] = 0.04
            c = [0, 0, 0.5]
            c[ax] += s * 0.5
            parts.append(rbox("panel", C, tuple(size), tuple(c), 0.015, panel, segments=2))
    for ax in range(2):  # a raised white shape on each side panel
        for s in (-1, 1):
            c = [0, 0, 0.5]
            c[ax] += s * 0.53
            d = cyl("dot", C, 0.17, 0.03, (0, 0, 0), T['white'], verts=30)
            transform(d, loc=tuple(c), rot=(0 if ax == 0 else math.pi / 2, math.pi / 2 if ax == 0 else 0, 0))
            parts.append(d)
    return done(name, parts)


def toy_ball():
    cols = [T['red'], T['yellow'], T['blue'], T['green']]
    sph = sphere("ball", C, 0.6, (0, 0, 0.6), T['white'], seg=48, rings=24)
    paint_fn(sph, lambda p, n: cols[int(((math.atan2(p.y, p.x) + math.pi) / (2 * math.pi)) * 8) % 4] if abs(p.z - 0.6) < 0.5 else T['white'])
    return done("SM_ToyBall", [sph])


def toy_pad():
    parts = [rbox("pad", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.12, T['green'])]
    studs(parts, 3.0, 3.0, 0.0, T['green'], pitch=1.0, h=0.05)
    return done("SM_ToyPad", parts)


def toy_crayon(name, color):
    parts = []
    crayon(parts, 0, 0, 0.9, 13.0, color, label_z=(3.0, 9.0))
    return done(name, parts)


def toy_bear():
    b, d = T['brown'], '#f2c79b'
    parts = [sphere("body", C, 3.0, (0, 0, 3.0), b, scale=(1, 0.9, 1.1), seg=40, rings=20)]
    parts.append(sphere("belly", C, 2.0, (0, -1.6, 2.9), d, scale=(1, 0.5, 1.1), seg=32, rings=16))
    parts.append(sphere("head", C, 2.2, (0, 0, 7.6), b, seg=40, rings=20))
    parts.append(sphere("muzzle", C, 0.9, (0, -1.9, 7.2), d, scale=(1.1, 0.8, 0.8), seg=24, rings=12))
    parts.append(sphere("nose", C, 0.3, (0, -2.55, 7.5), T['black'], seg=16, rings=8))
    for s in (-1, 1):
        parts.append(sphere("ear", C, 0.8, (s * 1.6, 0, 9.4), b, scale=(1, 0.6, 1), seg=24, rings=12))
        parts.append(sphere("eye", C, 0.25, (s * 0.75, -1.95, 8.2), T['black'], seg=16, rings=8))
        parts.append(sphere("arm", C, 0.9, (s * 2.9, -0.6, 4.0), b, scale=(1, 1, 1.8), seg=24, rings=12))
        parts.append(sphere("leg", C, 1.1, (s * 1.7, -1.8, 0.9), b, scale=(1, 1.4, 0.9), seg=24, rings=12))
        parts.append(sphere("pad", C, 0.7, (s * 1.7, -3.2, 0.9), d, scale=(0.9, 0.3, 0.9), seg=20, rings=10))
    parts.append(torus("bow", C, 0.7, 0.3, (0, -1.6, 5.6), T['red'], maj_seg=24, min_seg=10))
    return done("SM_ToyBear", parts)


def toy_rings():
    cols = [T['red'], T['orange'], T['yellow'], T['green'], T['blue'], T['purple']]
    parts = [cyl("base", C, 2.4, 0.8, (0, 0, 0.4), T['wood'], verts=48, bevel_r=0.2)]
    parts.append(cyl("pole", C, 0.4, 7.5, (0, 0, 4.0), T['wood'], verts=24, bevel_r=0.1))
    for i, c in enumerate(cols):
        R = 2.2 - i * 0.28
        parts.append(torus("ring", C, R * 0.62, R * 0.38, (0, 0, 1.3 + i * 0.95), c, maj_seg=40, min_seg=16, scale_z=1.15))
    parts.append(sphere("top", C, 0.7, (0, 0, 7.9), T['pink'], seg=24, rings=12))
    return done("SM_ToyRings", parts)


def toy_duck():
    y = T['yellow']
    parts = [sphere("body", C, 2.5, (0, 0, 2.0), y, scale=(1.4, 1.0, 0.8), seg=40, rings=20)]
    parts.append(sphere("head", C, 1.4, (1.8, 0, 4.2), y, seg=32, rings=16))
    parts.append(sphere("beak", C, 0.7, (3.1, 0, 4.0), T['orange'], scale=(1.2, 0.9, 0.45), seg=20, rings=10))
    parts.append(sphere("tail", C, 0.9, (-3.2, 0, 2.9), y, scale=(1, 0.7, 1), seg=20, rings=10))
    for s in (-1, 1):
        parts.append(sphere("eye", C, 0.22, (2.6, s * 0.7, 4.7), T['black'], seg=12, rings=6))
    return done("SM_ToyDuck", parts)


def toy_wall():
    # room wall segment 20 m wide, 12 m tall, 1 m thick: warm cream wallpaper, skirting board, a sunny window
    parts = stripes_box("paper", (1.0, 20.0, 11.4), (0, 0, 6.3), [T['cream'], T['cream2']], axis=1, n=10, radius=0.02)
    parts.append(rbox("skirt", C, (1.2, 20.0, 0.7), (0, 0, 0.35), 0.05, T['white']))
    parts.append(box("frame", C, (1.15, 7.0, 5.6), (0, 0, 7.0), T['white']))
    for gy in (-1.65, 1.65):
        for gz in (5.75, 8.25):
            parts.append(box("glass", C, (1.2, 3.0, 2.2), (0, gy, gz), T['sky']))
    parts.append(box("sill", C, (1.6, 7.6, 0.25), (0, 0, 4.1), T['white']))
    return done("SM_ToyRoomWall", parts)


def toy_rocket():
    parts = [cyl("body", C, 1.4, 7.0, (0, 0, 4.5), T['white'], verts=40, bevel_r=0.2)]
    parts.append(cyl("nose", C, 1.4, 3.0, (0, 0, 9.5), T['red'], verts=40, radius2=0.05))
    parts.append(cyl("window", C, 0.6, 0.2, (0, 0, 0), T['blue'], verts=32, bevel_r=0.05))
    transform(parts[-1], loc=(0, -1.4, 6.0), rot=(math.pi / 2, 0, 0))
    for i in range(3):
        a = 2 * math.pi * i / 3
        f = rbox("fin", C, (0.25, 1.6, 2.6), (0, 0, 0), 0.08, T['red'])
        transform(f, loc=(1.6 * math.cos(a), 1.6 * math.sin(a), 1.6), rot=(0, 0, a + math.pi / 2))
        parts.append(f)
    parts.append(cyl("base", C, 1.0, 1.0, (0, 0, 0.5), T['yellow'], verts=32, radius2=1.4))
    return done("SM_ToyRocket", parts)


def toy_car(name, color):
    # chunky toy car, 2 x 1.1 x 1.1 m, nose toward +X
    parts = [rbox("body", C, (2.0, 1.0, 0.5), (0, 0, 0.5), 0.12, color)]
    parts.append(rbox("cab", C, (1.0, 0.9, 0.45), (-0.15, 0, 0.95), 0.1, color))
    for s in (-1, 1):
        parts.append(box("win", C, (0.8, 0.02, 0.3), (-0.15, s * 0.455, 0.95), T['sky']))
    parts.append(box("wsh", C, (0.02, 0.8, 0.32), (0.36, 0, 0.95), T['sky']))
    for x in (-0.6, 0.6):
        for s in (-1, 1):
            w = cyl("wheel", C, 0.27, 0.2, (0, 0, 0), T['black'], verts=40)
            transform(w, loc=(x, s * 0.5, 0.27), rot=(math.pi / 2, 0, 0))
            hub = cyl("hub", C, 0.12, 0.22, (0, 0, 0), T['white'], verts=30)
            transform(hub, loc=(x, s * 0.5, 0.27), rot=(math.pi / 2, 0, 0))
            parts += [w, hub]
    for s in (-1, 1):
        parts.append(box("lamp", C, (0.03, 0.18, 0.12), (1.0, s * 0.3, 0.55), T['yellow']))
    return done(name, parts)


def toy_spintop():
    parts = [cyl("tip", C, 0.05, 0.5, (0, 0, 0.25), T['black'], verts=30, radius2=0.9)]
    for i, (z, col) in enumerate([(0.62, T['red']), (0.86, T['yellow']), (1.1, T['blue'])]):
        parts.append(cyl("band", C, 0.95 - i * 0.12, 0.24, (0, 0, z), col, verts=60, radius2=0.95 - (i + 1) * 0.12))
    parts.append(cyl("cap", C, 0.6, 0.12, (0, 0, 1.28), T['green'], verts=60, radius2=0.25))
    parts.append(cyl("handle", C, 0.1, 0.55, (0, 0, 1.6), T['red'], verts=30))
    parts.append(sphere("knob", C, 0.16, (0, 0, 1.9), T['red'], seg=12, rings=6))
    return done("SM_ToySpinTop", parts)


def toy_gears():
    parts = [gear("g1", 0.75, 0.95, 10, 0.2, 0.0, T['red'])]
    g2 = gear("g2", 0.55, 0.72, 8, 0.2, 0.0, T['yellow']); transform(g2, loc=(1.55, 0.2, 0)); parts.append(g2)
    g3 = gear("g3", 0.45, 0.6, 7, 0.2, 0.0, T['blue']); transform(g3, loc=(0.6, 1.4, 0)); parts.append(g3)
    for (x, y) in ((0, 0), (1.55, 0.2), (0.6, 1.4)):
        parts.append(cyl("peg", C, 0.15, 0.32, (x, y, 0.16), T['white'], verts=30))
    return done("SM_ToyGears", parts)


def toy_house():
    # open-front dollhouse: wooden box with floors, red gable roof, little ramp; front = -Y
    w, d, h = 6.0, 4.0, 6.0
    parts = [box("floor", C, (w, d, 0.25), (0, 0, 0.125), T['wood'])]
    parts.append(box("back", C, (w, 0.25, h), (0, d / 2 - 0.125, h / 2), T['cream']))
    for s in (-1, 1):
        parts.append(box("side", C, (0.25, d, h), (s * (w / 2 - 0.125), 0, h / 2), T['cream']))
    parts.append(box("mid", C, (w, d, 0.25), (0, 0, h / 2), T['wood']))
    parts.append(box("inner", C, (0.2, d - 0.3, h / 2), (0.5, 0.1, h / 4), T['wood']))
    for s in (-1, 1):  # gable roof
        r = box("roof", C, (w + 0.6, 0.2, d * 0.72), (0, 0, 0), T['red'])
        transform(r, loc=(0, s * d * 0.25, h + d * 0.25), rot=(s * math.radians(45), 0, 0))
        parts.append(r)
    for s in (-1, 1):  # gable ends
        for flip in (0, 1):
            bm = bmesh.new()
            vs = [bm.verts.new((s * (w / 2 - 0.12), -d / 2, h)), bm.verts.new((s * (w / 2 - 0.12), d / 2, h)),
                  bm.verts.new((s * (w / 2 - 0.12), 0, h + d / 2))]
            bm.faces.new(vs[::-1] if flip else vs)
            parts.append(paint(_obj_from_bm(bm, "gable", C), T['cream2']))
    parts.append(box("win", C, (1.2, 0.05, 1.0), (-1.5, d / 2 + 0.01, h * 0.75), T['sky']))
    rp = box("ramp", C, (0.9, 3.4, 0.15), (0, 0, 0), T['woodd'])
    transform(rp, loc=(1.6, -d / 2 - 1.4, h / 4), rot=(math.radians(-55), 0, 0))
    parts.append(rp)
    return done("SM_ToyHouse", parts)


# =====================================================================================
# ICE KINGDOM  (ref: map_Ice.png - white snow, teal crystals, ice-brick walls, snow banks with ice spikes)
# =====================================================================================
I = dict(snow='#ffffff', snow2='#eef6fb', ice='#bfeaf5', ice2='#9fdcec', icebr='#d9f4fa', teal='#2f9a96', teal2='#4fbcb2',
         teal3='#8fe0d4', rock='#8e979f', rock2='#aab3bb', wood='#8b5a36', woodl='#a8703f', carrot='#ff8a3d',
         coal='#33373d', scarf='#ff5b7f', pine='#2f7a5a', pined='#245f47', mount='#9fb1c2')
ICEB = [I['ice'], I['ice2'], I['icebr']]


def ice_tile():
    return done("SM_IceTile", [rbox("snow", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.18, I['snow'], segments=4)])


def snow_lumps(parts, length, z, width, height, n, seed, axis=1):
    rng = random.Random(seed)
    for i in range(n):
        t = -length / 2 + length * (i + 0.5) / n + rng.uniform(-0.1, 0.1)
        c = (0, t, z) if axis == 1 else (t, 0, z)
        sc = (width / 2, length / n * 0.75, height) if axis == 1 else (length / n * 0.75, width / 2, height)
        parts.append(ico("lump", C, 1.0, c, I['snow'] if i % 3 else I['snow2'], scale=sc, subdiv=1, jitter=0.1, seed=seed + i,
                         flat_bottom=-0.3))


def ice_fence():
    rng = random.Random(4)
    parts = []
    for row in range(3):  # ice bricks through the whole thickness, staggered
        n = 3 if row % 2 == 0 else 4
        w = 5.0 / n
        for i in range(n):
            y0 = -2.5 + i * w
            parts.append(rbox("ice", C, (0.92, w - 0.07, 0.74), (0, y0 + w / 2, 0.4 + row * 0.8), 0.06, rng.choice(ICEB)))
    snow_lumps(parts, 5.1, 2.75, 1.25, 0.75, 4, 40)
    for i in range(6):  # teal ice spikes along the top
        y = -2.1 + i * 0.85 + rng.uniform(-0.12, 0.12)
        hgt = rng.uniform(0.7, 1.25)
        parts += crystal("spike", C, 0.13, hgt, rng.choice([I['teal2'], I['teal3']]), tip=0.5,
                         loc=(rng.uniform(-0.15, 0.15), y, 3.05), rot=(rng.uniform(-0.2, 0.2), rng.uniform(-0.15, 0.15), rng.uniform(0, 1)))
    for side in (-1, 1):
        for i in range(5):
            y = -2.2 + i * 1.1 + rng.uniform(-0.15, 0.15)
            h = rng.uniform(0.35, 0.7)
            parts.append(cyl("icicle", C, 0.08, h, (side * 0.5, y, 2.4 - h / 2), I['icebr'], verts=30, radius2=0.0))
    return done("SM_IceFence", parts)


def ice_plateau():
    # 12 x 5 m, 2 m high: ice-brick sides, thick snow cap with drapes
    rng = random.Random(5)
    parts = []
    courses_shell(parts, 12.0, 5.0, 0.0, 1.62, 0.54, 1.6, lambda r: r.choice(ICEB), depth=0.6, gap=0.05, rng=rng, core=I['ice2'])
    parts.append(rbox("cap", C, (12.1, 5.1, 0.45), (0, 0, 1.78), 0.16, I['snow']))
    for i in range(22):
        side = i % 2 * 2 - 1
        x = rng.uniform(-5.6, 5.6)
        h = rng.uniform(0.3, 0.75)
        parts.append(sphere("drape", C, 0.32, (x, side * 2.53, 1.62 - h / 2), I['snow'], scale=(1.0, 0.5, h / 0.64), seg=8, rings=4))
    for i in range(10):
        x = rng.uniform(-5.5, 5.5)
        parts.append(cyl("icicle", C, 0.1, 0.6, (x, rng.choice([-1, 1]) * 2.55, 1.2), I['icebr'], verts=30, radius2=0.0))
    return done("SM_IcePlateau", parts)


def ice_ramp():
    parts = [wedge("snow", C, 6.0, 2.9, 2.0, I['snow'], radius=0.12)]
    for side in (-1, 1):
        r = wedge("edge", C, 6.0, 0.25, 2.12, I['ice2'], radius=0.1)
        transform(r, loc=(0, side * 1.42, 0))
        parts.append(r)
    return done("SM_IceRamp", parts)


def ice_crystals():
    # teal crystal cluster on a snow mound; main crystal fits the 1.1 m collision cylinder, 3.5 m high
    rng = random.Random(6)
    parts = [ico("mound", C, 1.0, (0, 0, 0), I['snow'], scale=(1.35, 1.35, 0.45), subdiv=1, jitter=0.08, seed=3, flat_bottom=0.0)]
    parts += crystal("main", C, 0.5, 3.6, I['teal2'], tip=0.28, rot=(0, 0, 0.3), tip_color=I['teal3'])
    for i in range(6):
        a = 2 * math.pi * i / 6 + rng.uniform(-0.2, 0.2)
        h = rng.uniform(1.3, 2.5)
        parts += crystal("sat", C, rng.uniform(0.22, 0.32), h, [I['teal'], I['teal3'], I['teal2']][i % 3], tip=0.32,
                         loc=(0.62 * math.cos(a), 0.62 * math.sin(a), 0.1), rot=(0, rng.uniform(0.25, 0.45), a))
        transform(parts[-1], rot=(0, 0, 0)); transform(parts[-2], rot=(0, 0, 0))
    return done("SM_IceCrystals", parts)


def ice_snowman():
    parts = [sphere("b1", C, 0.62, (0, 0, 0.58), I['snow'], seg=32, rings=16)]
    parts.append(sphere("b2", C, 0.46, (0, 0, 1.38), I['snow'], seg=32, rings=16))
    parts.append(sphere("b3", C, 0.34, (0, 0, 1.97), I['snow'], seg=32, rings=16))
    parts.append(cyl("nose", C, 0.07, 0.4, (0, 0, 0), I['carrot'], verts=12, radius2=0.005))
    transform(parts[-1], loc=(0, -0.48, 1.97), rot=(math.pi / 2, 0, 0))
    for s in (-1, 1):
        parts.append(sphere("eye", C, 0.05, (s * 0.12, -0.3, 2.07), I['coal'], seg=10, rings=6))
        parts.append(sweep("arm", C, [(s * 0.4, 0, 1.45), (s * 0.75, 0, 1.62), (s * 0.95, 0, 1.85)], 0.035,
                           lambda i: I['wood'], sides=5))
        parts.append(sweep("twig", C, [(s * 0.78, 0, 1.64), (s * 0.86, 0, 1.52)], 0.025, lambda i: I['wood'], sides=5))
    for k in range(3):
        parts.append(sphere("btn", C, 0.05, (0, -0.45, 1.25 + k * 0.17), I['coal'], seg=10, rings=6))
    parts.append(torus("scarf", C, 0.33, 0.09, (0, 0, 1.72), I['scarf'], maj_seg=24, min_seg=10))
    parts.append(rbox("tail", C, (0.14, 0.05, 0.4), (0.18, -0.33, 1.55), 0.02, I['scarf']))
    parts.append(cyl("hat", C, 0.24, 0.36, (0, 0, 2.43), I['coal'], verts=24, bevel_r=0.03))
    parts.append(cyl("band", C, 0.245, 0.07, (0, 0, 2.3), I['scarf'], verts=24))
    parts.append(cyl("brim", C, 0.36, 0.05, (0, 0, 2.27), I['coal'], verts=24, bevel_r=0.02))
    return done("SM_IceSnowman", parts)


def ice_block():
    parts = [rbox("b1", C, (1.0, 0.98, 0.95), (0, -0.5, 0.475), 0.05, I['ice']),
             rbox("b2", C, (1.0, 0.98, 0.95), (0, 0.5, 0.475), 0.05, I['icebr'])]
    snow_lumps(parts, 2.0, 0.95, 1.05, 0.22, 3, 77)
    return done("SM_IceBlock", parts)


def ice_igloo():
    parts = []
    dome = sphere("dome", C, 2.0, (0, 0, 0), I['snow'], seg=64, rings=36)
    bm = bmesh.new(); bm.from_mesh(dome.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.01], context='VERTS')
    bm.to_mesh(dome.data); bm.free()
    transform(dome, scale=(1, 1, 0.9))

    def blocks(p, n):  # staggered snow-block pattern: rows by height, alternate shade per block
        row = int(p.z / 0.36)
        a = (math.atan2(p.y, p.x) / (2 * math.pi) * 16 + (row % 2) * 0.5)
        return I['snow'] if (int(math.floor(a)) + row) % 2 else '#e4f0f8'
    paint_fn(dome, blocks)
    parts.append(dome)
    tun = cyl("tunnel", C, 0.7, 1.4, (0, 0, 0), I['snow'], verts=40)
    transform(tun, loc=(0, -2.0, 0.35), rot=(math.pi / 2, 0, 0))
    parts.append(tun)
    door = cyl("door", C, 0.5, 0.1, (0, 0, 0), '#3d6a8a', verts=40)
    transform(door, loc=(0, -2.72, 0.42), rot=(math.pi / 2, 0, 0))
    parts.append(door)
    return done("SM_IceIgloo", parts)


def pine(name, h):
    # snow-laden pine: green tiers almost covered by snow, green showing at the skirt edges
    parts = [cyl("trunk", C, 0.25 * h / 6, h * 0.25, (0, 0, h * 0.125), I['wood'], verts=30)]
    for k in range(4):
        r = (1.55 - k * 0.33) * h / 6
        z = h * (0.16 + k * 0.19)
        parts.append(cyl("cone", C, r, h * 0.3, (0, 0, z + h * 0.15), I['pine'] if k % 2 == 0 else I['pined'], verts=40, radius2=0.02))
        parts.append(cyl("snow", C, r * 0.86, h * 0.24, (0, 0, z + h * 0.06 + h * 0.12 + 0.05), I['snow'], verts=40, radius2=0.02))
    return done(name, parts)


def ice_floe():
    parts = [rbox("floe", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.16, I['ice2'])]
    parts.append(rbox("snow", C, (2.6, 2.6, 0.05), (0, 0, 0.0), 0.02, I['snow']))
    return done("SM_IceFloe", parts)


def ice_mountain():
    parts = [cyl("rock", C, 20.0, 30.0, (0, 0, 15.0), I['mount'], verts=45, radius2=1.0)]
    parts.append(cyl("cap", C, 11.2, 14.6, (0, 0, 22.8), I["snow"], verts=45, radius2=0.7))
    return done("SM_IceMountain", parts)


def ice_rock():
    parts = [ico("rock", C, 1.0, (0, 0, 0.55), I['rock'], scale=(1.4, 1.0, 0.75), subdiv=1, jitter=0.15, seed=12, flat_bottom=-0.7)]
    parts.append(ico("rock2", C, 0.55, (1.2, 0.6, 0.3), I['rock2'], subdiv=1, jitter=0.15, seed=13, flat_bottom=-0.5))
    parts.append(ico("cap", C, 1.0, (0, 0, 1.0), I['snow'], scale=(1.2, 0.85, 0.32), subdiv=1, jitter=0.1, seed=14, flat_bottom=-0.3))
    return done("SM_IceRock", parts)


def ice_tower():
    # wooden lookout tower with a snowy roof (decoration outside the fence)
    parts = []
    for x in (-1.2, 1.2):
        for y in (-1.2, 1.2):
            parts.append(box("leg", C, (0.22, 0.22, 4.6), (x, y, 2.3), I['wood']))
    parts.append(box("deck", C, (3.0, 3.0, 0.22), (0, 0, 3.0), I['woodl']))
    for s in (-1, 1):
        parts.append(box("rail", C, (2.6, 0.1, 0.1), (0, s * 1.2, 3.9), I['wood']))
        parts.append(box("rail", C, (0.1, 2.6, 0.1), (s * 1.2, 0, 3.9), I['wood']))
        b = box("brace", C, (0.1, 3.3, 0.12), (0, 0, 0), I['wood'])
        transform(b, loc=(s * 1.2, 0, 1.5), rot=(0.75, 0, 0)); parts.append(b)
    parts.append(box("roof", C, (3.3, 3.3, 0.25), (0, 0, 4.7), I['woodl']))
    parts.append(ico("snowroof", C, 1.0, (0, 0, 4.85), I['snow'], scale=(1.8, 1.8, 0.3), subdiv=1, jitter=0.05, seed=5, flat_bottom=0))
    for k in range(6):  # ladder
        parts.append(box("rung", C, (0.5, 0.06, 0.06), (0, -1.55, 0.4 + k * 0.48), I['woodl']))
    for s in (-1, 1):
        parts.append(box("ladder", C, (0.07, 0.07, 3.0), (s * 0.27, -1.55, 1.5), I['wood']))
    return done("SM_IceTower", parts)


# =====================================================================================
# BEACH WATER PARK  (ref: map_Beach.png - golden sand, turquoise sea, weathered wood, rope fences, rocks, palms)
# =====================================================================================
B = dict(sand='#f3d08a', sand2='#e8bf74', castle='#e6c07a', castled='#c9a05e', water='#3fc4d8', water2='#7fe1ff', red='#ef5350',
         white='#ffffff', yellow='#ffd23f', blue='#3f8cff', green='#47c97a', wood='#b98252', woodd='#94603a', woodl='#d09a62',
         rope='#d8bc84', palm='#4caf50', palmd='#2f8f3e', palml='#7ccf5a', trunk='#9a6a40', trunkd='#7d5432', orange='#ff9f43',
         pink='#ff7eb6', teal='#2ec4b6', purple='#a78bfa', rock='#9c9a95', rock2='#b8b4ac')


def beach_tile():
    return done("SM_BeachTile", [rbox("sand", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.15, B['white'])])


def beach_pool():
    # 10 x 10 m pool cut 0.4 m into the floor. Mesh origin = pool centre at floor level (z=0).
    parts = []
    parts.append(rbox("floor", C, (10.0, 10.0, 0.2), (0, 0, -0.5), 0.0, '#5fd0f0'))
    for k in range(5):
        parts.append(rbox("lane", C, (0.25, 8.0, 0.02), (-4 + k * 2, 0, -0.395), 0.0, '#2ba6cc'))
    parts.append(rbox("water", C, (9.6, 9.6, 0.04), (0, 0, -0.36), 0.0, B['water']))
    for s in (-1, 1):
        for k in range(5):  # rim of alternating white / pale-blue tiles
            col = '#f4f1e8' if k % 2 == 0 else '#cfeff7'
            parts.append(rbox("rim", C, (2.04, 0.5, 0.5), (-4.08 + k * 2.04, s * 4.85, -0.2), 0.06, col))
            parts.append(rbox("rim", C, (0.5, 2.04, 0.5), (s * 4.85, -4.08 + k * 2.04, -0.2), 0.06, col if s > 0 else ('#cfeff7' if k % 2 == 0 else '#f4f1e8')))
    return done("SM_BeachPool", parts)


def rope(parts, y0, y1, z, sag, x=0.0, r=0.05):
    pts = [(x, y0 + (y1 - y0) * t / 8, z - sag * 4 * (t / 8) * (1 - t / 8)) for t in range(9)]
    parts.append(sweep("rope", C, pts, r, lambda i: B['rope'], sides=5, caps=False))


def beach_fence():
    # rope fence: weathered posts every 2.5 m, four sagging ropes, low sand bank
    parts = [ico("bank", C, 1.0, (0, 0, 0), B['sand2'], scale=(0.8, 2.8, 0.35), subdiv=2, jitter=0.05, seed=2, flat_bottom=0)]
    for y in (0.0, 2.5):
        parts.append(cyl("post", C, 0.17, 4.2, (0, y, 2.1), B['woodd'] if y else B['wood'], verts=30, bevel_r=0.03))
        parts.append(cyl("cap", C, 0.2, 0.12, (0, y, 4.26), B['woodl'], verts=30))
    for z, sag in ((1.0, 0.3), (2.0, 0.3), (3.0, 0.3), (3.95, 0.25)):
        rope(parts, -2.5, 0.0, z, sag)
        rope(parts, 0.0, 2.5, z, sag)
    return done("SM_BeachFence", parts)


def beach_tower():
    # lifeguard tower: 5 x 5 m wooden base 2.7 m (vertical planks, dark corner posts), deck at 3 m, rails, flag, life ring
    rng = random.Random(3)
    parts = [box("core", C, (4.9, 4.9, 2.7), (0, 0, 1.35), B['woodd'])]
    for side in range(4):
        for i in range(10):
            t = -2.25 + i * 0.5
            col = rng.choice([B['wood'], B['woodl'], '#c58c58'])
            if side < 2:
                parts.append(box("plank", C, (0.08, 0.46, 2.7), ((1 if side == 0 else -1) * 2.48, t, 1.35), col))
            else:
                parts.append(box("plank", C, (0.46, 0.08, 2.7), (t, (1 if side == 2 else -1) * 2.48, 1.35), col))
    for x in (-2.45, 2.45):
        for y in (-2.45, 2.45):
            parts.append(box("cpost", C, (0.32, 0.32, 3.95), (x, y, 1.97), B['woodd']))
    parts.append(rbox("deck", C, (5.2, 5.2, 0.3), (0, 0, 2.85), 0.05, B['woodl']))
    for s in (-1, 1):
        parts.append(box("rail", C, (5.0, 0.14, 0.14), (0, s * 2.45, 3.9), B['wood']))
        parts.append(box("rail", C, (0.14, 5.0, 0.14), (s * 2.45, 0, 3.9), B['wood']))
        parts.append(box("rail", C, (5.0, 0.1, 0.1), (0, s * 2.45, 3.45), B['wood']))
        parts.append(box("rail", C, (0.1, 5.0, 0.1), (s * 2.45, 0, 3.45), B['wood']))
    parts.append(cyl("mast", C, 0.08, 3.5, (2.3, 2.3, 4.75), B['white'], verts=30))
    parts.append(rbox("flag", C, (0.05, 1.2, 0.7), (2.3, 1.65, 6.1), 0.02, B['red']))
    ring = torus("buoy", C, 0.45, 0.13, (0, 0, 0), B['red'], maj_seg=24, min_seg=8)
    paint_fn(ring, lambda p, n: B['red'] if int((math.atan2(p.z, p.y) + math.pi) / (math.pi / 2)) % 2 else B['white'])
    transform(ring, loc=(0, 0, 0), rot=(0, math.pi / 2, 0))
    transform(ring, loc=(-2.6, 0, 1.6))
    parts.append(ring)
    return done("SM_BeachTower", parts)


def beach_slide():
    parts = [wedge("slide", C, 9.0, 2.7, 3.0, '#5ad0f0', radius=0.08)]
    for side in (-1, 1):
        r = wedge("tube", C, 9.0, 0.3, 3.35, B['blue'], radius=0.13)
        transform(r, loc=(0, side * 1.35, 0))
        parts.append(r)
    return done("SM_BeachSlide", parts)


def beach_pier():
    # 14 x 3 m boardwalk, 1.5 m high: plank deck in three wood tones, posts, cross beams
    rng = random.Random(8)
    parts = [rbox("box", C, (14.0, 3.0, 1.4), (0, 0, 0.7), 0.06, B['woodd'])]
    for i in range(28):
        x = -7 + 0.25 + i * 0.5
        parts.append(box("plank", C, (0.46, 3.1, 0.12), (x, 0, 1.44), rng.choice([B['wood'], B['woodl'], '#c58c58'])))
    for i in range(8):
        x = -6.5 + i * 13 / 7
        for s in (-1, 1):
            parts.append(cyl("post", C, 0.17, 1.9, (x, s * 1.52, 1.0), B['trunkd'], verts=30))
    for s in (-1, 1):
        parts.append(box("beam", C, (14.0, 0.1, 0.2), (0, s * 1.53, 0.5), B['wood']))
    return done("SM_BeachPier", parts)


def beach_pier_ramp():
    parts = [wedge("ramp", C, 6.0, 3.0, 1.5, B['woodd'], radius=0.05)]
    slope = math.atan2(1.5, 6.0)
    for i in range(1, 12):
        x = i * 0.5
        g = rbox("plank", C, (0.44, 3.05, 0.04), (0, 0, 0), 0.0, B['wood'] if i % 2 else B['woodl'])
        transform(g, loc=(x, 0, x / 6.0 * 1.5 + 0.01), rot=(0, -slope, 0))
        parts.append(g)
    return done("SM_BeachPierRamp", parts)


def beach_ball():
    cols = [B['red'], B['white'], B['blue'], B['white'], B['yellow'], B['white']]
    sph = sphere("ball", C, 0.6, (0, 0, 0.6), B['white'], seg=48, rings=24)
    paint_fn(sph, lambda p, n: cols[int(((math.atan2(p.y, p.x) + math.pi) / (2 * math.pi)) * 6) % 6] if abs(p.z - 0.6) < 0.55 else B['white'])
    return done("SM_BeachBall", [sph])


def merlons(parts, cx, cy, z, half, color, size=0.16):
    for i in (-1, 1):
        for j in (-1, 1):
            parts.append(box("merlon", C, (size, size, size), (cx + i * (half - size / 2), cy + j * (half - size / 2), z + size / 2), color))


def beach_castle():
    # 2 x 2 m sandcastle, 1.5 m main block; square towers with crenellations, arched door
    s, d = B['castle'], B['castled']
    parts = [rbox("base", C, (2.0, 2.0, 0.6), (0, 0, 0.3), 0.06, s)]
    for x in (-0.62, 0.62):
        for y in (-0.62, 0.62):
            parts.append(box("tower", C, (0.62, 0.62, 1.15), (x, y, 0.575 + 0.0), s))
            merlons(parts, x, y, 1.15, 0.33, s)
            parts.append(box("slit", C, (0.08, 0.02, 0.2), (x, y - 0.32, 0.85), d))
    parts.append(box("keep", C, (0.9, 0.9, 1.5), (0, 0, 0.75), mix(s, '#ffffff', 0.12)))
    merlons(parts, 0, 0, 1.5, 0.47, mix(s, '#ffffff', 0.12), size=0.18)
    parts.append(box("door", C, (0.34, 0.03, 0.5), (0, -1.0, 0.25), d))
    parts.append(cyl("arch", C, 0.17, 0.03, (0, 0, 0), d, verts=40))
    transform(parts[-1], loc=(0, -1.0, 0.5), rot=(math.pi / 2, 0, 0))
    parts.append(cyl("flagpole", C, 0.03, 0.7, (0, 0, 1.95), B['white'], verts=8))
    parts.append(rbox("flag", C, (0.03, 0.35, 0.22), (0, 0.18, 2.18), 0.0, B['red']))
    return done("SM_BeachCastle", parts)


def beach_surf(name, color, stripe):
    b = sphere("board", C, 1.0, (0, 0, 0), color, scale=(0.32, 0.07, 1.15), seg=32, rings=16)
    transform(b, loc=(0, 0, 1.1))
    s = rbox("stripe", C, (0.08, 0.16, 1.9), (0, 0, 1.1), 0.02, stripe)
    return done(name, [b, s])


def beach_float():
    parts = [torus("float", C, 0.9, 0.38, (0, 0, 0.0), B['pink'], maj_seg=40, min_seg=16)]
    paint_fn(parts[0], lambda p, n: B['pink'] if int((math.atan2(p.y, p.x) + math.pi) / (math.pi / 4)) % 2 else B['white'])
    return done("SM_BeachFloat", parts)


def frond(parts, base, yaw, length, droop, width, colors):
    """Palm frond: drooping V-folded leaf strip, one flat colour per half-segment. Built twice (top and a slightly
    lower, reversed underside) so it shows from below too (the web renderer culls back faces)."""
    n = 5
    ca, sa = math.cos(yaw), math.sin(yaw)
    for under in (False, True):
        bm = bmesh.new()
        cols = []
        rows = []
        dz = -0.03 if under else 0.0
        for j in range(n + 1):
            t = j / n
            dist = length * t
            z = base[2] + 0.35 * length * t - droop * t * t * length + dz
            w = width * math.sin(math.pi * min(1.0, t * 1.15)) if j < n else 0.0
            cx, cy = base[0] + ca * dist, base[1] + sa * dist
            px, py = -sa, ca
            fold = 0.25 * w
            rows.append((bm.verts.new((cx, cy, z + fold)), bm.verts.new((cx + px * w, cy + py * w, z - fold * 0.2)),
                         bm.verts.new((cx - px * w, cy - py * w, z - fold * 0.2))))
        for j in range(n):
            c0, l0, r0 = rows[j]
            c1, l1, r1 = rows[j + 1]
            for f, col in (((c0, l0, l1, c1), colors[0]), ((c0, c1, r1, r0), colors[1])):
                bm.faces.new(f[::-1] if under else f)
                cols.append(mix(col, '#000000', 0.18) if under else col)
        ob = _obj_from_bm(bm, "frond", C)
        parts.append(paint_faces(ob, cols))


def beach_palm(name, h=8.0):
    rng = random.Random(len(name))
    n = 10
    pts, radii = [], []
    for i in range(n + 1):
        t = i / n
        pts.append((math.sin(t * 1.25) * 1.4 * h / 8, 0, t * h))
        radii.append(0.34 - t * 0.14)
    parts = [sweep("trunk", C, pts, 0.3, lambda i: B['trunk'] if i % 2 else B['trunkd'], sides=7, radii=radii)]
    top = pts[-1]
    for k in range(9):
        a = 2 * math.pi * k / 9 + rng.uniform(-0.15, 0.15)
        cs = [B['palm'], B['palmd']] if k % 2 else [B['palml'], B['palm']]
        frond(parts, (top[0], top[1], top[2] - 0.1), a, rng.uniform(2.8, 3.4), rng.uniform(0.55, 0.8), 0.55, cs)
    for k in range(3):
        parts.append(ico("coco", C, 0.22, (top[0] + 0.28 * math.cos(k * 2.1), 0.28 * math.sin(k * 2.1), top[2] - 0.35), '#6b4a2b',
                         subdiv=1))
    return done(name, parts)


def beach_umbrella(name, a, b):
    parts = [cyl("pole", C, 0.06, 2.6, (0, 0, 1.3), B['white'], verts=30)]
    canopy = cyl("canopy", C, 1.7, 0.55, (0, 0, 2.47), a, verts=40, radius2=0.03)
    paint_fn(canopy, lambda p, n: a if int(((math.atan2(p.y, p.x) + math.pi) / (2 * math.pi)) * 8 + 0.0001) % 2 else b)
    parts.append(canopy)
    return done(name, parts)


def beach_raft():
    parts = [rbox("raft", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.18, B['yellow'])]
    for s in (-1, 1):
        parts.append(rbox("tube", C, (3.0, 0.4, 0.4), (0, s * 1.3, 0.0), 0.19, B['orange']))
    return done("SM_BeachRaft", parts)


def beach_island():
    parts = [sphere("sand", C, 1.0, (0, 0, 0), B['sand'], scale=(18, 14, 3.0), seg=40, rings=16)]
    parts.append(sphere("hill", C, 1.0, (2, 1, 1.0), B['green'], scale=(9, 7, 6.0), seg=32, rings=16))
    return done("SM_BeachIsland", parts)


def beach_lighthouse():
    parts = stripes_box("tower", (3.0, 3.0, 18.0), (0, 0, 9.0), [B['red'], B['white']], axis=2, n=6, radius=0.6)
    parts.append(cyl("lamp", C, 1.6, 2.0, (0, 0, 19.0), B['yellow'], verts=24, bevel_r=0.1))
    parts.append(cyl("roof", C, 2.0, 1.8, (0, 0, 20.9), B['red'], verts=24, radius2=0.1))
    return done("SM_BeachLighthouse", parts)


def beach_rock():
    parts = [ico("r1", C, 1.0, (0, 0, 0.5), B['rock'], scale=(1.3, 1.0, 0.8), subdiv=1, jitter=0.15, seed=21, flat_bottom=-0.6)]
    parts.append(ico("r2", C, 0.6, (1.2, 0.5, 0.35), B['rock2'], subdiv=1, jitter=0.15, seed=22, flat_bottom=-0.5))
    parts.append(ico("r3", C, 0.4, (-0.9, 0.9, 0.2), B['rock2'], subdiv=1, jitter=0.15, seed=23, flat_bottom=-0.4))
    return done("SM_BeachRock", parts)


def beach_hut():
    # wooden hut on stilts with a ramp (decoration outside the fence); front = -Y
    rng = random.Random(4)
    parts = []
    for x in (-1.8, 1.8):
        for y in (-1.5, 1.5):
            parts.append(box("stilt", C, (0.25, 0.25, 1.6), (x, y, 0.8), B['trunkd']))
    parts.append(box("floor", C, (4.4, 3.8, 0.25), (0, 0, 1.6), B['woodl']))
    for i in range(9):  # plank walls
        t = -1.8 + i * 0.45
        parts.append(box("wb", C, (0.43, 0.1, 2.3), (t, 1.4, 2.85), rng.choice([B['wood'], '#c58c58'])))
        parts.append(box("wf", C, (0.43, 0.1, 2.3), (t, -1.4, 2.85), rng.choice([B['wood'], '#c58c58'])))
    for s in (-1, 1):
        parts.append(box("ws", C, (0.1, 2.9, 2.3), (s * 1.95, 0, 2.85), B['wood']))
    parts.append(box("door", C, (0.8, 0.05, 1.5), (0.6, -1.47, 2.45), B['trunkd']))
    parts.append(box("win", C, (0.7, 0.05, 0.6), (-1.0, -1.47, 3.0), '#4a3a2a'))
    for s in (-1, 1):
        r = box("roof", C, (4.8, 2.6, 0.18), (0, 0, 0), B['woodd'])
        transform(r, loc=(0, s * 1.05, 4.55), rot=(s * math.radians(-28), 0, 0))
        parts.append(r)
    rp = box("ramp", C, (1.0, 3.0, 0.12), (0, 0, 0), B['wood'])
    transform(rp, loc=(0.6, -2.85, 0.8), rot=(math.radians(-32), 0, 0))
    parts.append(rp)
    return done("SM_BeachHut", parts)


def beach_crates():
    parts = []
    for (x, y, z, yaw) in ((0, 0, 0, 0.1), (1.05, 0.1, 0, -0.15), (0.5, 0.05, 1.0, 0.3)):
        c = rbox("crate", C, (1.0, 1.0, 1.0), (0, 0, 0.5), 0.03, B['woodl'])
        transform(c, loc=(x, y, z), rot=(0, 0, yaw)); parts.append(c)
        for s in (-1, 1):
            e = box("slat", C, (1.04, 0.12, 1.04), (0, s * 0.45, 0.5), B['woodd'])
            transform(e, loc=(x, y, z), rot=(0, 0, yaw)); parts.append(e)
    for (x, y) in ((-1.0, 0.4), (-0.9, -0.7)):
        parts.append(cyl("barrel", C, 0.42, 1.0, (x, y, 0.5), B['wood'], verts=50, bevel_r=0.04))
        for z in (0.2, 0.8):
            parts.append(cyl("hoop", C, 0.44, 0.07, (x, y, z), '#4b4b4b', verts=50))
    return done("SM_BeachCrates", parts)


def beach_logs():
    parts = []
    rng = random.Random(9)
    for (y, z) in ((-0.6, 0.25), (0.0, 0.25), (0.6, 0.25), (-0.3, 0.7), (0.3, 0.7), (0.0, 1.1)):
        L = rng.uniform(2.2, 2.8)
        lg = cyl("log", C, 0.26, L, (0, 0, 0), B['trunk'], verts=40)
        transform(lg, loc=(rng.uniform(-0.15, 0.15), y, z), rot=(0, math.pi / 2, rng.uniform(-0.15, 0.15)))
        parts.append(lg)
    return done("SM_BeachLogs", parts)


# =====================================================================================
# STEAM GEAR FACTORY  (ref: map_Factory.png - concrete yard, red-brick sheds, rusty catwalks, green tanks, chain-link)
# =====================================================================================
F = dict(brass='#d4a03c', brass2='#b8862e', copper='#c8743e', iron='#6b737b', dark='#4b525a', plate='#8e979f', brick='#b8553a',
         brick2='#9e4630', brickl='#c8664a', mortar='#d9c3a8', wood='#c9823e', woodd='#9a5f2a', hazard='#ffc93c', black='#2f3337',
         teal='#4fc1b3', red='#d64b3b', steam='#f2ece2', glass='#9fc7d8', rust='#b5562f', rust2='#8f3f22', green='#6f8f4a',
         greend='#55733a', concrete='#b8b2a7', concd='#8f897e', roof='#b5714a', roofd='#8f5636', steel='#7d858c')


def fac_tile():
    # concrete slab (white: tinted per tile): expansion joints, grime patches, a few rivets
    parts = [rbox("slab", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.06, '#ffffff')]
    parts.append(box("joint", C, (4.9, 0.06, 0.01), (0, 0, 0.002), '#c9c5bd'))
    parts.append(box("joint", C, (0.06, 4.9, 0.01), (0, 0, 0.002), '#c9c5bd'))
    rng = random.Random(31)
    for k in range(5):  # irregular grime / oil patches
        cx, cy, r = rng.uniform(-1.8, 1.8), rng.uniform(-1.8, 1.8), rng.uniform(0.3, 0.95)
        bm = bmesh.new()
        n = 9
        sx = rng.uniform(0.6, 1.4)
        vs = [bm.verts.new((cx + sx * r * rng.uniform(0.45, 1.0) * math.cos(2 * math.pi * i / n),
                            cy + r * rng.uniform(0.45, 1.0) * math.sin(2 * math.pi * i / n), 0.004 + 0.001 * k)) for i in range(n)]
        bm.faces.new(vs)
        parts.append(paint(_obj_from_bm(bm, "grime", C), ['#cfc6b6', '#d9d1c2', '#bfb4a2', '#e0d9cc', '#a99c88'][k]))
    return done("SM_FacTile", parts)


def chainlink(parts, y0, y1, z0, z1, pitch=0.38, t=0.03, color='#8d949a'):
    """Diagonal wire mesh in the YZ plane (x = 0), clipped to the panel."""
    W, H = y1 - y0, z1 - z0
    for sgn in (1, -1):
        c = -H
        while c < W:
            # line: y = c + s, z = s (sgn=1) or z = H - s (sgn=-1), s in [0, H]
            s0, s1 = max(0.0, -c), min(H, W - c)
            if s1 - s0 > 0.05:
                ya, yb = y0 + c + s0, y0 + c + s1
                za, zb = (z0 + s0, z0 + s1) if sgn > 0 else (z1 - s0, z1 - s1)
                L = math.hypot(yb - ya, zb - za)
                w = box("wire", C, (t, L, t), (0, 0, 0), color)
                transform(w, loc=(0, (ya + yb) / 2, (za + zb) / 2), rot=(math.atan2(zb - za, yb - ya), 0, 0))
                parts.append(w)
            c += pitch * math.sqrt(2)


def fac_fence():
    rng = random.Random(8)
    parts = []
    courses_shell(parts, 0.9, 5.0, 0.0, 1.2, 0.3, 0.9, lambda r: r.choice([F['brick'], F['brick2'], F['brickl']]),
                  depth=0.45, gap=0.04, rng=rng, core=F['mortar'])
    parts.append(rbox("cap", C, (1.0, 5.02, 0.16), (0, 0, 1.28), 0.03, F['concrete']))
    chainlink(parts, -2.5, 2.5, 1.36, 3.9)
    for y in (0.0, 2.5):
        parts.append(cyl("post", C, 0.075, 2.75, (0, y, 1.36 + 1.375), F['steel'], verts=30))
    for z in (1.4, 3.92):
        p = cyl("rail", C, 0.05, 5.0, (0, 0, 0), F['steel'], verts=30)
        transform(p, loc=(0, 0, z), rot=(math.pi / 2, 0, 0))
        parts.append(p)
    return done("SM_FacFence", parts)


def fac_gear_platform():
    # rotating centre: 1 m high gear plinth, radius 4.5 m (teeth to 4.85)
    parts = [cyl("drum", C, 4.4, 0.8, (0, 0, 0.4), F['dark'], verts=72, bevel_r=0.06)]
    parts.append(gear("gear", 4.45, 4.85, 36, 0.3, 0.7, F['brass']))
    parts.append(torus("ring", C, 2.9, 0.18, (0, 0, 1.0), F['brass2'], maj_seg=60, min_seg=6, scale_z=0.25))
    parts.append(cyl("hub", C, 1.0, 0.06, (0, 0, 1.0), F['copper'], verts=40, bevel_r=0.02))
    for i in range(6):
        a = 2 * math.pi * i / 6
        r = rbox("spoke", C, (3.0, 0.35, 0.04), (0, 0, 0), 0.01, F['copper'])
        transform(r, loc=(2.6 * math.cos(a), 2.6 * math.sin(a), 1.0), rot=(0, 0, a))
        parts.append(r)
    for i in range(12):
        a = 2 * math.pi * i / 12
        parts.append(rbox("hz", C, (0.5, 0.2, 0.03), (0, 0, 0), 0.0, F['hazard'] if i % 2 else F['black']))
        transform(parts[-1], loc=(4.0 * math.cos(a), 4.0 * math.sin(a), 1.0), rot=(0, 0, a + math.pi / 2))
    return done("SM_FacGearPlatform", parts)


def fac_platform():
    # 6 x 6 x 3 m steel block: riveted panels, rust patches, hazard edge, gear emblem
    rng = random.Random(12)
    parts = [rbox("body", C, (6.0, 6.0, 2.8), (0, 0, 1.4), 0.12, F['iron'])]
    parts.append(rbox("top", C, (6.1, 6.1, 0.2), (0, 0, 2.9), 0.05, F['plate']))
    for i in range(12):
        for s in (-1, 1):
            parts.append(box("hz", C, (0.25, 0.04, 0.2), (-2.75 + i * 0.5, s * 3.04, 2.9), F['hazard'] if i % 2 else F['black']))
            parts.append(box("hz", C, (0.04, 0.25, 0.2), (s * 3.04, -2.75 + i * 0.5, 2.9), F['hazard'] if i % 2 else F['black']))
    for side in range(4):
        for k in (-1.5, 1.5):  # vertical ribs splitting each face into panels
            x, y = [(3.02, k), (-3.02, k), (k, 3.02), (k, -3.02)][side]
            sx, sy = (0.08, 0.16) if side < 2 else (0.16, 0.08)
            parts.append(box("rib", C, (sx, sy, 2.7), (x, y, 1.4), F['dark']))
        for z in (0.25, 2.55):
            for k in (-2.25, -0.75, 0.75, 2.25):
                x, y = [(3.03, k), (-3.03, k), (k, 3.03), (k, -3.03)][side]
                parts.append(box("rivet", C, (0.1, 0.1, 0.1), (x, y, z), F['brass']))
        for p in range(2):  # rust patches
            t, z, w, h = rng.uniform(-2.2, 2.2), rng.uniform(0.5, 2.0), rng.uniform(0.5, 1.1), rng.uniform(0.3, 0.8)
            x, y = [(3.012, t), (-3.012, t), (t, 3.012), (t, -3.012)][side]
            sx, sy = (0.01, w) if side < 2 else (w, 0.01)
            parts.append(box("rust", C, (sx, sy, h), (x, y, z), rng.choice([F['rust'], F['rust2']])))
    g = gear("deco", 0.9, 1.15, 12, 0.12, 0, F['copper'])
    transform(g, loc=(0, -3.05, 1.4), rot=(math.pi / 2, 0, 0))
    parts.append(g)
    return done("SM_FacPlatform", parts)


def fac_catwalk():
    # 28 m long (along X), 2 m wide, top at 3 m, 0.3 m thick: grating deck, rusty rails
    parts = [rbox("deck", C, (28.0, 2.0, 0.3), (0, 0, 2.85), 0.04, F['dark'])]
    for i in range(27):
        parts.append(box("grate", C, (0.06, 1.9, 0.02), (-13.5 + i * 1.0 + 0.5, 0, 3.005), F['steel']))
    for s in (-1, 1):
        parts.append(box("rail", C, (28.0, 0.08, 0.08), (0, s * 0.96, 3.95), F['rust']))
        parts.append(box("rail", C, (28.0, 0.06, 0.06), (0, s * 0.96, 3.48), F['rust']))
        parts.append(box("kick", C, (28.0, 0.04, 0.15), (0, s * 0.98, 3.07), F['hazard']))
        for i in range(15):
            parts.append(box("post", C, (0.08, 0.08, 1.0), (-14 + i * 2.0, s * 0.96, 3.45), F['rust2']))
    for i in range(14):
        parts.append(box("beam", C, (0.15, 2.0, 0.25), (-13 + i * 2.0, 0, 2.6), F['rust2']))
    return done("SM_FacCatwalk", parts)


def fac_ramp_generic(name, length, height, rails):
    parts = [wedge("ramp", C, length, 2.9, height, F['rust'], radius=0.05)]
    slope = math.atan2(height, length)
    n = int(length / 0.5)
    for i in range(1, n):
        x = i * 0.5
        g = box("tread", C, (0.07, 2.6, 0.03), (0, 0, 0), F['rust2'])
        transform(g, loc=(x, 0, x / length * height + 0.01), rot=(0, -slope, 0))
        parts.append(g)
    for k in range(7):  # hazard chevron band at the foot
        y = -1.2 + k * 0.4
        g = box("hz", C, (0.6, 0.4, 0.025), (0, 0, 0), F['hazard'] if k % 2 == 0 else F['black'])
        transform(g, loc=(0.4, y, 0.4 / length * height + 0.02), rot=(0, -slope, 0))
        parts.append(g)
    if rails:
        for side in (-1, 1):
            r = wedge("rail", C, length, 0.15, height + 0.2, F['rust2'], radius=0.05)
            transform(r, loc=(0, side * 1.45, 0))
            parts.append(r)
    return done(name, parts)


def fac_boiler():
    # green riveted tank (collision r 2.5 m, 6.9 m high incl. chimney)
    parts = [cyl("tank", C, 2.5, 4.4, (0, 0, 2.2), F['green'], verts=72, bevel_r=0.15)]
    dome = sphere("dome", C, 2.5, (0, 0, 4.4), F['green'], seg=64, rings=24)
    bm = bmesh.new(); bm.from_mesh(dome.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 4.39], context='VERTS')
    bm.to_mesh(dome.data); bm.free()
    parts.append(dome)
    for z in (0.5, 2.2, 3.9):
        parts.append(torus("band", C, 2.52, 0.1, (0, 0, z), F['greend'], maj_seg=48, min_seg=6))
    g = cyl("gauge", C, 0.45, 0.12, (0, 0, 0), '#ffffff', verts=40, bevel_r=0.04)
    transform(g, loc=(0, -2.55, 3.0), rot=(math.pi / 2, 0, 0))
    parts.append(g)
    parts.append(torus("gring", C, 0.45, 0.06, (0, 0, 0), F['brass'], maj_seg=24, min_seg=6))
    transform(parts[-1], loc=(0, -2.58, 3.0), rot=(math.pi / 2, 0, 0))
    parts.append(box("needle", C, (0.05, 0.02, 0.32), (0.06, -2.64, 3.08), F['red']))
    parts.append(cyl("chimney", C, 0.35, 2.2, (1.0, 0.6, 6.4), F['dark'], verts=30))
    parts.append(sweep("pipe", C, [(-1.2, -1.9, 1.0), (-1.2, -2.6, 1.0), (-1.2, -2.6, 4.6), (-0.6, -1.4, 5.6)], 0.16,
                       lambda i: F['copper'], sides=8))
    parts.append(box("hatch", C, (1.0, 0.1, 1.3), (1.2, -2.25, 1.1), F['greend']))
    return done("SM_FacBoiler", parts)


def fac_crate():
    parts = [rbox("box", C, (1.0, 1.0, 1.0), (0, 0, 0.5), 0.03, F['wood'])]
    for ax in range(3):
        for s in (-1, 1):
            for t in (-1, 1):
                size = [1.04, 1.04, 1.04]
                o = [(1, 2), (0, 2), (0, 1)][ax]
                size[o[0]] = 0.1
                size[o[1]] = 0.1
                c = [0, 0, 0.5]
                c[o[0]] += s * 0.47
                c[o[1]] += t * 0.47
                parts.append(box("edge", C, tuple(size), tuple(c), F['woodd']))
    for s in (-1, 1):
        d = box("diag", C, (0.04, 1.2, 0.1), (0, 0, 0), F['woodd'])
        transform(d, loc=(s * 0.5, 0, 0.5), rot=(math.pi / 4, 0, 0))
        parts.append(d)
        for z in (0.35, 0.65):  # plank seams
            parts.append(box("seam", C, (0.015, 0.84, 0.025), (s * 0.505, 0, z), F['woodd']))
            parts.append(box("seam", C, (0.84, 0.015, 0.025), (0, s * 0.505, z), F['woodd']))
    return done("SM_FacCrate", parts)


def fac_barrel():
    parts = [cyl("barrel", C, 0.45, 1.1, (0, 0, 0.55), F['red'], verts=50, bevel_r=0.04)]
    for z in (0.2, 0.55, 0.9):
        parts.append(torus("hoop", C, 0.46, 0.035, (0, 0, z), F['dark'], maj_seg=24, min_seg=4))
    parts.append(box("hz", C, (0.5, 0.02, 0.16), (0, -0.455, 0.72), F['hazard']))
    parts.append(cyl("lid", C, 0.1, 0.04, (0.2, 0, 1.11), F['dark'], verts=30))
    return done("SM_FacBarrel", parts)


def fac_pipe():
    p = cyl("pipe", C, 0.4, 3.0, (0, 0, 0), F['copper'], verts=40, bevel_r=0.04)
    transform(p, loc=(0, 0, 0.4), rot=(math.pi / 2, 0, 0))
    parts = [p]
    for y in (-1.3, 0, 1.3):
        f = cyl("flange", C, 0.48, 0.15, (0, 0, 0), F['brass'], verts=40, bevel_r=0.03)
        transform(f, loc=(0, y, 0.4), rot=(math.pi / 2, 0, 0))
        parts.append(f)
    parts.append(cyl("valve", C, 0.25, 0.05, (0, 0, 1.0), F['red'], verts=30))
    parts.append(cyl("stem", C, 0.05, 0.25, (0, 0, 0.85), F['dark'], verts=8))
    return done("SM_FacPipe", parts)


def fac_cog():
    g = gear("cog", 0.75, 0.92, 14, 0.3, -0.15, F['brass'])
    transform(g, rot=(math.pi / 2, 0, 0))
    transform(g, loc=(0, 0, 0.95))
    hub = cyl("hub", C, 0.25, 0.4, (0, 0, 0), F['copper'], verts=30)
    transform(hub, loc=(0, 0, 0.95), rot=(math.pi / 2, 0, 0))
    base = rbox("base", C, (0.6, 1.2, 0.15), (0, 0, 0.075), 0.04, F['dark'])
    return done("SM_FacCog", [g, hub, base])


def fac_lift():
    parts = [rbox("plate", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.08, F['iron'])]
    for i in range(6):
        parts.append(box("grate", C, (2.6, 0.08, 0.03), (0, -1.25 + i * 0.5, 0.0), F['dark']))
    for s in (-1, 1):
        for k in range(6):
            parts.append(box("hz", C, (0.5, 0.15, 0.06), (-1.25 + k * 0.5, s * 1.42, 0.0), F['hazard'] if k % 2 else F['black']))
    return done("SM_FacLift", parts)


def fac_chimney():
    # tapered brick stack with dark bands and a flared crown
    n = 22
    pts = [(0, 0, float(i)) for i in range(n + 1)]
    radii = [1.8 - 0.4 * i / n for i in range(n + 1)]
    parts = [sweep("stack", C, pts, 1.8, lambda i: F['brick'] if i % 2 else F['brickl'], sides=12, radii=radii)]
    for z in (6, 12, 18):
        parts.append(torus("band", C, 1.8 - 0.4 * z / n + 0.02, 0.18, (0, 0, z), F['dark'], maj_seg=24, min_seg=4))
    parts.append(cyl("crown", C, 1.5, 1.2, (0, 0, 22.6), F['brick2'], verts=60, radius2=1.85))
    parts.append(torus("lip", C, 1.85, 0.16, (0, 0, 23.2), F['dark'], maj_seg=24, min_seg=4))
    parts.append(cyl("soot", C, 1.6, 0.05, (0, 0, 23.15), '#2a2a2a', verts=60))
    return done("SM_FacChimney", parts)


def fac_shed():
    # red-brick workshop: mortar lines, sawtooth roof with skylights, roll-up door, downpipes. Front = -Y.
    parts = [rbox("walls", C, (14.0, 10.0, 7.0), (0, 0, 3.5), 0.1, F['brick'])]
    for k in range(1, 11):  # mortar courses
        z = k * 0.62
        for s in (-1, 1):
            parts.append(box("mortar", C, (14.04, 0.02, 0.06), (0, s * 5.0, z), F['brick2']))
            parts.append(box("mortar", C, (0.02, 10.04, 0.06), (s * 7.0, 0, z), F['brick2']))
    parts.append(box("plinth", C, (14.1, 10.1, 0.6), (0, 0, 0.3), F['concd']))
    for i in range(3):  # sawtooth roof
        x0 = -7 + i * 14 / 3
        w = wedge("roof", C, 14 / 3, 10.2, 2.5, F['roof'], radius=0.04, x0=x0)
        transform(w, loc=(0, 0, 7.0))
        parts.append(w)
        parts.append(box("glass", C, (0.1, 9.0, 2.0), (x0 + 14 / 3 - 0.06, 0, 8.2), F['glass']))
        for k in range(4):
            parts.append(box("mull", C, (0.14, 0.1, 2.0), (x0 + 14 / 3 - 0.06, -3.4 + k * 2.27, 8.2), F['dark']))
    for k in range(3):
        parts.append(box("win", C, (1.6, 0.1, 1.6), (-5.2 + k * 2.6, -5.02, 4.3), F['glass']))
        parts.append(box("lintel", C, (1.9, 0.14, 0.2), (-5.2 + k * 2.6, -5.04, 5.2), F['concd']))
    parts.append(box("door", C, (3.4, 0.1, 3.8), (4.2, -5.03, 1.9), F['steel']))
    for k in range(7):
        parts.append(box("slat", C, (3.4, 0.14, 0.05), (4.2, -5.06, 0.4 + k * 0.5), F['dark']))
    for x in (-6.8, 6.8):
        parts.append(cyl("downpipe", C, 0.14, 7.0, (x, -5.15, 3.5), F['copper'], verts=30))
    return done("SM_FacShed", parts)


def fac_wallgear():
    g = gear("big", 4.0, 4.7, 24, 0.6, -0.3, F['brass'])
    hub = cyl("hub", C, 1.0, 0.9, (0, 0, 0), F['copper'], verts=32, bevel_r=0.1)
    parts = [g, hub]
    for i in range(6):
        a = 2 * math.pi * i / 6
        r = rbox("spoke", C, (3.2, 0.5, 0.4), (0, 0, 0), 0.08, F['brass'])
        transform(r, loc=(2.2 * math.cos(a), 2.2 * math.sin(a), 0), rot=(0, 0, a))
        parts.append(r)
    parts.append(torus("ring", C, 3.7, 0.3, (0, 0, 0), F['brass2'], maj_seg=48, min_seg=6))
    return done("SM_FacWallGear", parts)


def steam_puff():
    rng = random.Random(9)
    parts = []
    for i in range(6):
        r = rng.uniform(1.2, 2.2)
        parts.append(ico("puff", C, r, (rng.uniform(-2, 2), rng.uniform(-1.5, 1.5), rng.uniform(0, 3.5)), F['steam'], subdiv=1,
                         jitter=0.08, seed=i))
    return done("SM_FacSteam", parts)


def fac_tank():
    # horizontal green storage tank on steel saddles with a copper pipe (decoration outside the fence)
    t = cyl("tank", C, 1.4, 5.0, (0, 0, 0), F['green'], verts=60, bevel_r=0.2)
    transform(t, loc=(0, 0, 1.9), rot=(0, math.pi / 2, 0))
    parts = [t]
    for x in (-1.6, 1.6):
        parts.append(box("saddle", C, (0.4, 2.0, 0.9), (x, 0, 0.45), F['dark']))
        b = torus("band", C, 1.42, 0.07, (0, 0, 0), F['greend'], maj_seg=40, min_seg=4)
        transform(b, loc=(x, 0, 1.9), rot=(0, math.pi / 2, 0)); parts.append(b)
    parts.append(sweep("pipe", C, [(2.3, 0, 2.8), (2.3, 0, 3.9), (3.4, 0, 3.9), (3.4, 0, 0.0)], 0.15, lambda i: F['copper'], sides=8))
    parts.append(cyl("valve", C, 0.3, 0.06, (0, 0, 0), F['red'], verts=30))
    transform(parts[-1], loc=(3.55, 0, 2.0), rot=(0, math.pi / 2, 0))
    return done("SM_FacTank", parts)


def fac_pallets():
    parts = []
    for k in range(4):
        z = k * 0.16
        for i in range(5):
            parts.append(box("board", C, (1.2, 0.18, 0.03), (0, -0.48 + i * 0.24, z + 0.145), F['wood'] if k % 2 else '#d9a060'))
        for y in (-0.45, 0, 0.45):
            parts.append(box("block", C, (1.2, 0.1, 0.1), (0, y, z + 0.05), F['woodd']))
    return done("SM_FacPallets", parts)


# ---------------- build everything ----------------
toy_tile(); toy_fence()
toy_block("SM_ToyBase", (8.0, 8.0, 1.5), T['blue'], 1)
toy_block("SM_ToyTop", (3.0, 3.0, 1.5), T['red'], 2)
toy_block("SM_ToyPlatform", (4.0, 10.0, 2.5), T['purple'], 3)
toy_single_brick("SM_ToyBrick", T['orange'])
toy_ramp("SM_ToySlide", 6.0, 3.0, 1.5, T['yellow'])
toy_ramp("SM_ToySlideHigh", 8.0, 3.0, 2.5, T['yellow'])
toy_cube("SM_ToyCubeA", T['red']); toy_cube("SM_ToyCubeB", T['blue']); toy_cube("SM_ToyCubeC", T['green'])
toy_ball(); toy_pad()
toy_crayon("SM_ToyCrayonRed", T['red']); toy_crayon("SM_ToyCrayonBlue", T['blue']); toy_crayon("SM_ToyCrayonGreen", T['green'])
toy_bear(); toy_rings(); toy_duck(); toy_wall(); toy_rocket()
toy_car("SM_ToyCarRed", T['red']); toy_car("SM_ToyCarBlue", T['blue']); toy_spintop(); toy_gears(); toy_house()

ice_tile(); ice_fence(); ice_plateau(); ice_ramp(); ice_crystals(); ice_snowman(); ice_block(); ice_igloo(); ice_floe(); ice_mountain()
pine("SM_IcePine", 8.0); ice_rock(); ice_tower()

beach_tile(); beach_pool(); beach_fence(); beach_tower(); beach_slide(); beach_pier(); beach_pier_ramp(); beach_ball(); beach_castle()
beach_surf("SM_BeachSurfA", B['teal'], B['white']); beach_surf("SM_BeachSurfB", B['orange'], B['yellow'])
beach_float(); beach_palm("SM_BeachPalm"); beach_umbrella("SM_BeachUmbrella", B['red'], B['white']); beach_umbrella("SM_BeachUmbrella2", B['blue'], B['yellow'])
beach_raft(); beach_island(); beach_lighthouse(); beach_rock(); beach_hut(); beach_crates(); beach_logs()

fac_tile(); fac_fence(); fac_gear_platform(); fac_platform(); fac_catwalk()
fac_ramp_generic("SM_FacRamp", 8.0, 3.0, True); fac_ramp_generic("SM_FacRampLow", 5.0, 1.0, False)
fac_boiler(); fac_crate(); fac_barrel(); fac_pipe(); fac_cog(); fac_lift(); fac_chimney(); fac_shed(); fac_wallgear(); steam_puff()
fac_tank(); fac_pallets()

for name, ob in ASSETS.items():
    export_fbx(ob, os.path.join(OUT, name + ".fbx"))
print("exported", len(ASSETS))
for name, ob in ASSETS.items():
    print(name, len(ob.data.polygons), tuple(round(x, 2) for x in ob.dimensions))
