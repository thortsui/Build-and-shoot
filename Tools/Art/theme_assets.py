"""Props for the Toy Room, Ice Kingdom, Beach Water Park and Steam Gear Factory maps.
Run inside Blender 4.2+ (blender --background --python Tools/Art/theme_assets.py), or exec() it.
Exports Tools/Art/FBX/SM_<Theme>*.fbx; then run Tools/ImportArt.bat.

All sizes are metres and match the gameplay collision in Source/BuildAndShoot/BASArenaThemes.cpp.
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


# =====================================================================================
# TOY ROOM
# =====================================================================================
T = dict(red='#ff5d5d', blue='#4fa3ff', yellow='#ffd23f', green='#5ad17a', orange='#ff9f43', purple='#a78bfa',
         wood='#e8b77e', woodd='#c98f55', white='#ffffff', pink='#ff8fc7', teal='#3fd0c9', brown='#a86b3c', black='#3a3a3a')
BRICKS = [T['red'], T['blue'], T['yellow'], T['green'], T['orange'], T['purple']]


def studs(parts, sx, sy, z, color, pitch=1.0, r=0.3, h=0.08):
    nx, ny = max(1, int(round(sx / pitch))), max(1, int(round(sy / pitch)))
    for i in range(nx):
        for j in range(ny):
            x = -sx / 2 + pitch * (i + 0.5) * sx / (nx * pitch)
            y = -sy / 2 + pitch * (j + 0.5) * sy / (ny * pitch)
            parts.append(cyl("stud", C, r, h, (x, y, z + h / 2), color, verts=20, bevel_r=0.025, segments=2))


def toy_tile():
    # foam puzzle mat: white (tinted per instance in UE), puzzle tabs on two sides
    parts = [rbox("mat", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.1, T['white'])]
    for k in (-1, 1):
        parts.append(cyl("tab", C, 0.35, 0.5, (2.48, k * 1.2, -0.25), T['white'], verts=24, bevel_r=0.08))
        parts.append(cyl("tab", C, 0.35, 0.5, (k * 1.2, 2.48, -0.25), T['white'], verts=24, bevel_r=0.08))
    return done("SM_ToyTile", parts)


def toy_fence():
    rng = random.Random(1)
    parts = []
    for row in range(4):
        off = 0 if row % 2 == 0 else 1.25
        x = -2.5 - off
        while x < 2.5:
            x0, x1 = max(x, -2.5), min(x + 2.5, 2.5)
            if x1 - x0 > 0.2:
                parts.append(rbox("brick", C, (0.95, x1 - x0 - 0.04, 0.96), (0, (x0 + x1) / 2, row + 0.5), 0.1, rng.choice(BRICKS)))
            x += 2.5
    # studs on top
    for i in range(5):
        parts.append(cyl("stud", C, 0.3, 0.18, (0, -2.0 + i, 4.09), T['yellow'], verts=20, bevel_r=0.04))
    return done("SM_ToyFence", parts)


def toy_block(name, size, color, stud_color=None):
    parts = [rbox("body", C, size, (0, 0, size[2] / 2), 0.18, color)]
    studs(parts, size[0], size[1], size[2], stud_color or color, pitch=1.0)
    return done(name, parts)


def toy_ramp(name, length, width, height, color):
    parts = [wedge("slide", C, length, width - 0.3, height, color, radius=0.06)]
    for side in (-1, 1):
        r = wedge("rail", C, length, 0.22, height + 0.25, T['blue'], radius=0.09)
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
    # a big dot on each side panel (like a letter stamp)
    for ax in range(2):
        for s in (-1, 1):
            c = [0, 0, 0.5]
            c[ax] += s * 0.53
            d = cyl("dot", C, 0.17, 0.03, (0, 0, 0), T['white'], verts=24)
            transform(d, loc=tuple(c), rot=(0 if ax == 0 else math.pi / 2, math.pi / 2 if ax == 0 else 0, 0))
            parts.append(d)
    return done(name, parts)


def toy_ball():
    parts = []
    cols = [T['red'], T['yellow'], T['blue'], T['green']]
    sph = sphere("ball", C, 0.6, (0, 0, 0.6), T['white'], seg=48, rings=24)
    paint_fn(sph, lambda p, n: cols[int(((math.atan2(p.y, p.x) + math.pi) / (2 * math.pi)) * 8) % 4] if abs(p.z - 0.6) < 0.5 else T['white'])
    parts.append(sph)
    return done("SM_ToyBall", parts)


def toy_pad():
    parts = [rbox("pad", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.12, T['green'])]
    studs(parts, 3.0, 3.0, 0.0, T['green'], pitch=1.0, h=0.05)
    return done("SM_ToyPad", parts)


def toy_crayon(name, color):
    parts = [cyl("body", C, 0.9, 10.0, (0, 0, 5.0), color, verts=6, bevel_r=0.08)]
    parts.append(cyl("wrap", C, 0.93, 6.0, (0, 0, 4.5), T['white'], verts=6, bevel_r=0.06))
    parts.append(cyl("band", C, 0.95, 0.4, (0, 0, 2.0), color, verts=6, bevel_r=0.05))
    parts.append(cyl("band", C, 0.95, 0.4, (0, 0, 7.0), color, verts=6, bevel_r=0.05))
    parts.append(cyl("tip", C, 0.9, 2.2, (0, 0, 11.1), color, verts=6, radius2=0.15))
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
    # room wall segment 20 m wide, 12 m tall, 1 m thick, striped wallpaper + skirting board
    parts = stripes_box("paper", (1.0, 20.0, 11.4), (0, 0, 6.3), ['#bde3ff', '#d9efff'], axis=1, n=10, radius=0.02)
    parts.append(rbox("skirt", C, (1.2, 20.0, 0.6), (0, 0, 0.3), 0.05, T['white']))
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


# =====================================================================================
# ICE KINGDOM
# =====================================================================================
I = dict(snow='#ffffff', snow2='#eef6ff', ice='#9fdcff', ice2='#6cc4f5', deep='#4aa8e8', carrot='#ff8a3d', coal='#33373d',
         scarf='#ff5b7f', wood='#9b6a43', pine='#3fae7a', pined='#2c8a5f', rock='#8fa4b8', lilac='#c9b8ff')


def ice_tile():
    return done("SM_IceTile", [rbox("snow", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.18, I['snow'], segments=4)])


def ice_fence():
    rng = random.Random(4)
    parts = []
    for row in range(3):
        n = 3 if row % 2 == 0 else 4
        w = 5.0 / n
        for i in range(n):
            y0 = -2.5 + i * w
            parts.append(rbox("ice", C, (0.92, w - 0.06, 1.08), (0, y0 + w / 2, 0.55 + row * 1.12), 0.14,
                              rng.choice([I['ice'], I['ice2'], '#b7e7ff'])))
    parts.append(rbox("cap", C, (1.1, 5.04, 0.6), (0, 0, 3.75), 0.28, I['snow']))
    for side in (-1, 1):
        for i in range(9):
            y = -2.3 + i * 0.57 + rng.uniform(-0.1, 0.1)
            h = rng.uniform(0.4, 0.9)
            parts.append(cyl("icicle", C, 0.09, h, (side * 0.5, y, 3.45 - h / 2), '#d8f3ff', verts=8, radius2=0.12))
    return done("SM_IceFence", parts)


def ice_plateau():
    # 12 x 5 m, 2 m high: ice body, thick snow cap with drapes
    rng = random.Random(5)
    parts = [rbox("body", C, (12.0, 5.0, 1.7), (0, 0, 0.85), 0.35, I['ice2'])]
    parts.append(rbox("cap", C, (12.1, 5.1, 0.45), (0, 0, 1.78), 0.22, I['snow']))
    for i in range(30):
        side = i % 2 * 2 - 1
        x = rng.uniform(-5.6, 5.6)
        h = rng.uniform(0.3, 0.8)
        parts.append(sphere("drape", C, 0.3, (x, side * 2.53, 1.65 - h / 2), I['snow'], scale=(1.0, 0.5, h / 0.6), seg=16, rings=10))
    for i in range(10):
        x = rng.uniform(-5.5, 5.5)
        parts.append(cyl("icicle", C, 0.1, 0.7, (x, rng.choice([-1, 1]) * 2.55, 1.1), '#d8f3ff', verts=8, radius2=0.14))
    return done("SM_IcePlateau", parts)


def ice_ramp():
    parts = [wedge("snow", C, 6.0, 2.9, 2.0, I['snow'], radius=0.12)]
    for side in (-1, 1):
        r = wedge("edge", C, 6.0, 0.25, 2.12, I['ice'], radius=0.1)
        transform(r, loc=(0, side * 1.42, 0))
        parts.append(r)
    return done("SM_IceRamp", parts)


def ice_pillars():
    rng = random.Random(6)
    parts = []
    for i in range(7):
        a = 2 * math.pi * i / 7
        r = 0.0 if i == 0 else 0.7
        h = 3.5 if i == 0 else rng.uniform(1.6, 2.8)
        c = cyl("crystal", C, 0.5 if i == 0 else 0.35, h, (0, 0, h / 2), I['ice'] if i % 2 else '#c6ecff', verts=6, radius2=0.05)
        transform(c, loc=(r * math.cos(a), r * math.sin(a), 0), rot=(rng.uniform(-0.15, 0.15) if i else 0, rng.uniform(-0.15, 0.15) if i else 0, a))
        parts.append(c)
    parts.append(cyl("base", C, 1.3, 0.4, (0, 0, 0.2), I['snow'], verts=32, bevel_r=0.15))
    return done("SM_IceCrystals", parts)


def ice_snowman():
    parts = [sphere("b1", C, 0.62, (0, 0, 0.58), I['snow'], seg=32, rings=16)]
    parts.append(sphere("b2", C, 0.46, (0, 0, 1.38), I['snow'], seg=32, rings=16))
    parts.append(sphere("b3", C, 0.34, (0, 0, 1.97), I['snow'], seg=32, rings=16))
    parts.append(cyl("nose", C, 0.07, 0.4, (0, 0, 0), I['carrot'], verts=12, radius2=0.005))
    transform(parts[-1], loc=(0, -0.48, 1.97), rot=(math.pi / 2, 0, 0))
    for s in (-1, 1):
        parts.append(sphere("eye", C, 0.05, (s * 0.12, -0.3, 2.07), I['coal'], seg=10, rings=6))
    for k in range(3):
        parts.append(sphere("btn", C, 0.05, (0, -0.45, 1.25 + k * 0.17), I['coal'], seg=10, rings=6))
    parts.append(torus("scarf", C, 0.33, 0.09, (0, 0, 1.72), I['scarf'], maj_seg=24, min_seg=10))
    parts.append(cyl("hat", C, 0.24, 0.36, (0, 0, 2.43), I['coal'], verts=24, bevel_r=0.03))
    parts.append(cyl("brim", C, 0.36, 0.05, (0, 0, 2.27), I['coal'], verts=24, bevel_r=0.02))
    return done("SM_IceSnowman", parts)


def ice_block():
    return done("SM_IceBlock", [rbox("blk", C, (1.0, 2.0, 1.0), (0, 0, 0.5), 0.12, I['ice']),
                                 rbox("snow", C, (1.04, 2.04, 0.2), (0, 0, 1.0), 0.1, I['snow'])])


def ice_igloo():
    parts = []
    dome = sphere("dome", C, 2.0, (0, 0, 0), I['snow'], seg=48, rings=24)
    bm = bmesh.new(); bm.from_mesh(dome.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.01], context='VERTS')
    bm.to_mesh(dome.data); bm.free()
    transform(dome, scale=(1, 1, 0.9))
    paint_fn(dome, lambda p, n: '#dfeffd' if (int((p.z + 0.001) / 0.36) % 2 == 0 and abs(p.z % 0.36) < 0.03) else I['snow'])
    parts.append(dome)
    tun = cyl("tunnel", C, 0.7, 1.4, (0, 0, 0), I['snow'], verts=32)
    transform(tun, loc=(0, -2.0, 0.35), rot=(math.pi / 2, 0, 0))
    parts.append(tun)
    door = cyl("door", C, 0.5, 0.1, (0, 0, 0), '#3d6a8a', verts=24)
    transform(door, loc=(0, -2.72, 0.42), rot=(math.pi / 2, 0, 0))
    parts.append(door)
    return done("SM_IceIgloo", parts)


def pine(name, h, snow=True, col=None):
    parts = [cyl("trunk", C, 0.25 * h / 6, h * 0.25, (0, 0, h * 0.125), I['wood'], verts=12)]
    for k in range(3):
        r = (1.6 - k * 0.42) * h / 6
        z = h * (0.2 + k * 0.24)
        parts.append(cyl("cone", C, r, h * 0.38, (0, 0, z + h * 0.19), col or (I['pine'] if k % 2 == 0 else I['pined']), verts=20, radius2=0.02))
        if snow:
            parts.append(cyl("snow", C, r * 0.62, h * 0.16, (0, 0, z + h * 0.3), I['snow'], verts=20, radius2=0.02))
    return done(name, parts)


def ice_floe():
    parts = [rbox("floe", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.16, I['ice'])]
    parts.append(rbox("snow", C, (2.6, 2.6, 0.05), (0, 0, 0.0), 0.02, I['snow']))
    return done("SM_IceFloe", parts)


def ice_mountain():
    parts = [cyl("rock", C, 20.0, 30.0, (0, 0, 15.0), I['rock'], verts=9, radius2=1.0)]
    parts.append(cyl("cap", C, 9.5, 14.5, (0, 0, 22.8), I['snow'], verts=9, radius2=0.6))
    return done("SM_IceMountain", parts)


# =====================================================================================
# BEACH WATER PARK
# =====================================================================================
B = dict(sand='#ffe6b0', sand2='#f5d391', water='#3cc8f0', water2='#7fe1ff', red='#ff5a5f', white='#ffffff',
         yellow='#ffd23f', blue='#3f8cff', green='#47c97a', wood='#c99364', woodd='#a8754b', palm='#42b86b',
         trunk='#a8784f', orange='#ff9f43', pink='#ff7eb6', teal='#2ec4b6', purple='#a78bfa', rock='#9aa6b2')


def beach_tile():
    return done("SM_BeachTile", [rbox("sand", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.15, B['white'])])


def beach_pool():
    # 10 x 10 m pool cut 0.4 m into the floor. Mesh origin = pool centre at floor level (z=0).
    parts = []
    parts.append(rbox("floor", C, (10.0, 10.0, 0.2), (0, 0, -0.5), 0.0, '#5fd0f5'))
    for k in range(5):  # lane tiles on the floor
        parts.append(rbox("lane", C, (0.25, 8.0, 0.02), (-4 + k * 2, 0, -0.395), 0.0, '#2b9fd8'))
    # water surface (ankle deep) as an opaque glossy sheet
    parts.append(rbox("water", C, (9.6, 9.6, 0.04), (0, 0, -0.36), 0.0, B['water']))
    # rim tiles around (flush with the floor, 0.5 m wide, inside the 10 m square)
    for s in (-1, 1):
        parts.append(rbox("rim", C, (10.2, 0.5, 0.5), (0, s * 4.85, -0.2), 0.08, B['white']))
        parts.append(rbox("rim", C, (0.5, 10.2, 0.5), (s * 4.85, 0, -0.2), 0.08, B['white']))
    return done("SM_BeachPool", parts)


def beach_fence():
    # beach windbreak: striped canvas between poles, 4 m
    parts = stripes_box("canvas", (0.25, 5.0, 3.4), (0, 0, 2.1), [B['red'], B['white'], B['blue'], B['white'], B['yellow'], B['white']], axis=1, n=6, radius=0.06)
    parts.append(cyl("pole", C, 0.18, 4.3, (0, 2.5, 2.15), B['wood'], verts=16, bevel_r=0.05))
    parts.append(sphere("knob", C, 0.25, (0, 2.5, 4.35), B['white'], seg=16, rings=8))
    parts.append(rbox("sandbank", C, (1.0, 5.0, 0.4), (0, 0, 0.2), 0.18, B['sand2']))
    return done("SM_BeachFence", parts)


def beach_tower():
    # lifeguard tower: 5 x 5 base 2.7 m (red/white stripes), deck on top at 3 m, rails, flag
    parts = stripes_box("base", (5.0, 5.0, 2.7), (0, 0, 1.35), [B['red'], B['white']], axis=2, n=6, radius=0.12)
    parts.append(rbox("deck", C, (5.2, 5.2, 0.3), (0, 0, 2.85), 0.08, B['wood']))
    for i in range(5):
        x = -2.5 + i * 1.25
        for s in (-1, 1):
            parts.append(cyl("post", C, 0.06, 0.9, (x, s * 2.5, 3.45), B['white'], verts=10))
            parts.append(cyl("post", C, 0.06, 0.9, (s * 2.5, x, 3.45), B['white'], verts=10))
    for s in (-1, 1):
        parts.append(rbox("rail", C, (5.1, 0.12, 0.12), (0, s * 2.5, 3.9), 0.05, B['white']))
        parts.append(rbox("rail", C, (0.12, 5.1, 0.12), (s * 2.5, 0, 3.9), 0.05, B['white']))
    parts.append(cyl("mast", C, 0.08, 3.5, (2.3, 2.3, 4.75), B['white'], verts=10))
    parts.append(rbox("flag", C, (0.05, 1.2, 0.7), (2.3, 1.65, 6.1), 0.02, B['red']))
    return done("SM_BeachTower", parts)


def beach_slide():
    parts = [wedge("slide", C, 9.0, 2.7, 3.0, B['water2'], radius=0.08)]
    for side in (-1, 1):
        r = wedge("tube", C, 9.0, 0.3, 3.35, B['blue'], radius=0.13)
        transform(r, loc=(0, side * 1.35, 0))
        parts.append(r)
    return done("SM_BeachSlide", parts)


def beach_pier():
    # 14 x 3 m boardwalk, 1.5 m high, solid wooden box with plank lines
    parts = [rbox("box", C, (14.0, 3.0, 1.4), (0, 0, 0.7), 0.08, B['woodd'])]
    for i in range(28):
        x = -7 + 0.25 + i * 0.5
        parts.append(rbox("plank", C, (0.46, 3.1, 0.12), (x, 0, 1.44), 0.03, B['wood'] if i % 2 else '#d6a271', segments=1))
    for i in range(8):
        x = -6.5 + i * 13 / 7
        for s in (-1, 1):
            parts.append(cyl("post", C, 0.16, 1.9, (x, s * 1.5, 1.0), B['woodd'], verts=12, bevel_r=0.04))
    return done("SM_BeachPier", parts)


def beach_pier_ramp():
    parts = [wedge("ramp", C, 6.0, 3.0, 1.5, B['woodd'], radius=0.05)]
    slope = math.atan2(1.5, 6.0)
    for i in range(1, 12):
        x = i * 0.5
        g = rbox("plank", C, (0.44, 3.05, 0.04), (0, 0, 0), 0.0, B['wood'])
        transform(g, loc=(x, 0, x / 6.0 * 1.5 + 0.01), rot=(0, -slope, 0))
        parts.append(g)
    return done("SM_BeachPierRamp", parts)


def beach_ball():
    cols = [B['red'], B['white'], B['blue'], B['white'], B['yellow'], B['white']]
    sph = sphere("ball", C, 0.6, (0, 0, 0.6), B['white'], seg=48, rings=24)
    paint_fn(sph, lambda p, n: cols[int(((math.atan2(p.y, p.x) + math.pi) / (2 * math.pi)) * 6) % 6] if abs(p.z - 0.6) < 0.55 else B['white'])
    return done("SM_BeachBall", [sph])


def beach_castle():
    s = B['sand2']
    parts = [rbox("base", C, (2.0, 2.0, 0.6), (0, 0, 0.3), 0.1, s)]
    for x in (-0.65, 0.65):
        for y in (-0.65, 0.65):
            parts.append(cyl("tower", C, 0.35, 0.9, (x, y, 1.05), s, verts=20, bevel_r=0.04))
            parts.append(cyl("roof", C, 0.38, 0.4, (x, y, 1.7), '#e9c27b', verts=20, radius2=0.02))
    parts.append(cyl("keep", C, 0.5, 1.1, (0, 0, 1.15), s, verts=24, bevel_r=0.05))
    parts.append(cyl("flagpole", C, 0.03, 0.6, (0, 0, 2.0), B['white'], verts=8))
    parts.append(rbox("flag", C, (0.03, 0.35, 0.22), (0, 0.18, 2.18), 0.0, B['red']))
    return done("SM_BeachCastle", parts)


def beach_surf(name, color, stripe):
    parts = []
    b = sphere("board", C, 1.0, (0, 0, 0), color, scale=(0.32, 0.07, 1.15), seg=32, rings=16)
    transform(b, loc=(0, 0, 1.1))
    parts.append(b)
    s = rbox("stripe", C, (0.08, 0.16, 1.9), (0, 0, 1.1), 0.02, stripe)
    parts.append(s)
    return done(name, parts)


def beach_float():
    parts = [torus("float", C, 0.9, 0.38, (0, 0, 0.0), B['pink'], maj_seg=40, min_seg=16)]
    for i in range(4):
        a = i * math.pi / 2
        seg = torus("seg", C, 0.9, 0.39, (0, 0, 0), B['white'], maj_seg=40, min_seg=16)
        bm = bmesh.new(); bm.from_mesh(seg.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(((math.atan2(f.calc_center_median().y, f.calc_center_median().x) - a + math.pi) % (2 * math.pi)) - math.pi) > 0.3], context='FACES')
        bm.to_mesh(seg.data); bm.free()
        parts.append(seg)
    return done("SM_BeachFloat", parts)


def beach_palm(name, h=8.0):
    parts = []
    n = 8
    for i in range(n):
        t = i / n
        x = math.sin(t * 1.2) * 1.2 * h / 8
        parts.append(cyl("trunk", C, 0.32 - t * 0.1, h / n + 0.05, (x, 0, (i + 0.5) * h / n), B['trunk'] if i % 2 else '#946743', verts=14, bevel_r=0.04))
    tx = math.sin(1.2) * 1.2 * h / 8
    for k in range(7):
        a = 2 * math.pi * k / 7
        leaf = sphere("leaf", C, 1.0, (0, 0, 0), B['palm'] if k % 2 else '#36a35c', scale=(2.4, 0.5, 0.12), seg=20, rings=10)
        transform(leaf, loc=(tx + 2.0 * math.cos(a), 2.0 * math.sin(a), h - 0.3), rot=(0, 0.35, a))
        parts.append(leaf)
    for k in range(3):
        parts.append(sphere("coco", C, 0.25, (tx + 0.3 * math.cos(k * 2.1), 0.3 * math.sin(k * 2.1), h - 0.5), '#7a5233', seg=12, rings=6))
    return done(name, parts)


def beach_umbrella(name, a, b):
    parts = [cyl("pole", C, 0.06, 2.6, (0, 0, 1.3), B['white'], verts=10)]
    canopy = cyl("canopy", C, 1.7, 0.55, (0, 0, 2.47), a, verts=16, radius2=0.03)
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


# =====================================================================================
# STEAM GEAR FACTORY
# =====================================================================================
F = dict(brass='#e0a84a', copper='#d9824a', iron='#7b8794', dark='#4a525c', plate='#a9b4bf', brick='#c4674b',
         brick2='#a9553e', mortar='#e9d5c0', wood='#b07b4f', hazard='#ffc93c', black='#2f3337', teal='#4fc1b3',
         red='#ef5b5b', steam='#f2f4f7', glass='#bfe8ff')


def fac_tile():
    parts = [rbox("plate", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.1, F['white'] if 'white' in F else '#ffffff')]
    for x in (-2.2, 2.2):
        for y in (-2.2, 2.2):
            parts.append(sphere("rivet", C, 0.09, (x, y, 0.0), '#d9d9d9', scale=(1, 1, 0.5), seg=12, rings=6))
    for k in range(4):  # grip lines
        parts.append(rbox("grip", C, (3.2, 0.12, 0.03), (0, -1.2 + k * 0.8, 0.0), 0.0, '#e6e6e6', segments=1))
    return done("SM_FacTile", parts)


def fac_fence():
    rng = random.Random(8)
    parts = []
    for row in range(8):
        off = 0 if row % 2 == 0 else 0.5
        y = -2.5 - off
        while y < 2.5:
            y0, y1 = max(y, -2.5), min(y + 1.0, 2.5)
            if y1 - y0 > 0.1:
                parts.append(rbox("brick", C, (0.9, y1 - y0 - 0.06, 0.44), (0, (y0 + y1) / 2, 0.25 + row * 0.5), 0.05,
                                  rng.choice([F['brick'], F['brick2'], '#d47456'])))
            y += 1.0
    parts.append(rbox("mortar", C, (0.84, 5.0, 4.0), (0, 0, 2.0), 0.02, F['mortar']))
    parts.append(rbox("cap", C, (1.1, 5.04, 0.3), (0, 0, 4.1), 0.08, F['dark']))
    for s in (-1, 1):
        p = cyl("pipe", C, 0.16, 5.0, (0, 0, 0), F['copper'], verts=16)
        transform(p, loc=(s * 0.55, 0, 3.3), rot=(math.pi / 2, 0, 0))
        parts.append(p)
        parts.append(cyl("flange", C, 0.22, 0.12, (0, 0, 0), F['brass'], verts=16))
        transform(parts[-1], loc=(s * 0.55, 0, 3.3), rot=(math.pi / 2, 0, 0))
    return done("SM_FacFence", parts)


def fac_gear_platform():
    # rotating centre: 1 m high gear plinth, radius 4.5 m (teeth to 4.85)
    parts = [cyl("drum", C, 4.4, 0.8, (0, 0, 0.4), F['dark'], verts=72, bevel_r=0.06)]
    parts.append(gear("gear", 4.45, 4.85, 36, 0.3, 0.7, F['brass']))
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
    parts = [rbox("body", C, (6.0, 6.0, 2.8), (0, 0, 1.4), 0.15, F['iron'])]
    parts.append(rbox("top", C, (6.1, 6.1, 0.2), (0, 0, 2.9), 0.06, F['plate']))
    for i in range(12):  # hazard stripes on the top edge
        for s in (-1, 1):
            parts.append(rbox("hz", C, (0.25, 0.04, 0.2), (-2.75 + i * 0.5, s * 3.04, 2.9), 0.0, F['hazard'] if i % 2 else F['black'], segments=1))
            parts.append(rbox("hz", C, (0.04, 0.25, 0.2), (s * 3.04, -2.75 + i * 0.5, 2.9), 0.0, F['hazard'] if i % 2 else F['black'], segments=1))
    for x in (-2.7, 0, 2.7):
        for z in (0.4, 1.4, 2.4):
            for s in (-1, 1):
                parts.append(sphere("rivet", C, 0.08, (x, s * 3.0, z), F['brass'], seg=10, rings=6))
                parts.append(sphere("rivet", C, 0.08, (s * 3.0, x, z), F['brass'], seg=10, rings=6))
    g = gear("deco", 0.9, 1.15, 12, 0.12, 0, F['copper'])
    transform(g, loc=(0, -3.05, 1.4), rot=(math.pi / 2, 0, 0))
    parts.append(g)
    return done("SM_FacPlatform", parts)


def fac_catwalk():
    # 28 m long (along X), 2 m wide, top at 3 m, 0.3 m thick, with side rails
    parts = [rbox("deck", C, (28.0, 2.0, 0.3), (0, 0, 2.85), 0.05, F['plate'])]
    for s in (-1, 1):
        parts.append(rbox("rail", C, (28.0, 0.08, 0.08), (0, s * 0.96, 3.95), 0.03, F['hazard']))
        for i in range(15):
            parts.append(cyl("post", C, 0.05, 1.0, (-14 + i * 2.0, s * 0.96, 3.45), F['dark'], verts=8))
    for i in range(14):
        parts.append(rbox("beam", C, (0.15, 2.0, 0.25), (-13 + i * 2.0, 0, 2.6), 0.02, F['dark'], segments=1))
    return done("SM_FacCatwalk", parts)


def fac_ramp():
    parts = [wedge("ramp", C, 8.0, 2.9, 3.0, F['iron'], radius=0.05)]
    slope = math.atan2(3.0, 8.0)
    for i in range(1, 16):
        x = i * 0.5
        g = rbox("tread", C, (0.08, 2.6, 0.03), (0, 0, 0), 0.0, F['hazard'] if i % 2 else F['dark'], segments=1)
        transform(g, loc=(x, 0, x / 8.0 * 3.0 + 0.01), rot=(0, -slope, 0))
        parts.append(g)
    for side in (-1, 1):
        r = wedge("rail", C, 8.0, 0.15, 3.2, F['dark'], radius=0.05)
        transform(r, loc=(0, side * 1.45, 0))
        parts.append(r)
    return done("SM_FacRamp", parts)


def fac_ramp_low():
    parts = [wedge("ramp", C, 5.0, 2.9, 1.0, F['iron'], radius=0.05)]
    slope = math.atan2(1.0, 5.0)
    for i in range(1, 10):
        x = i * 0.5
        g = rbox("tread", C, (0.08, 2.6, 0.03), (0, 0, 0), 0.0, F['hazard'] if i % 2 else F['dark'], segments=1)
        transform(g, loc=(x, 0, x / 5.0 + 0.01), rot=(0, -slope, 0))
        parts.append(g)
    return done("SM_FacRampLow", parts)


def fac_boiler():
    parts = [cyl("tank", C, 2.5, 4.4, (0, 0, 2.2), F['copper'], verts=48, bevel_r=0.2)]
    dome = sphere("dome", C, 2.5, (0, 0, 4.4), F['copper'], seg=48, rings=24)
    bm = bmesh.new(); bm.from_mesh(dome.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < 4.39], context='VERTS')
    bm.to_mesh(dome.data); bm.free()
    transform(dome, loc=(0, 0, 0))
    parts.append(dome)
    for z in (0.6, 2.2, 3.8):
        parts.append(torus("band", C, 2.52, 0.09, (0, 0, z), F['brass'], maj_seg=48, min_seg=8))
    g = cyl("gauge", C, 0.45, 0.12, (0, 0, 0), F['white'] if 'white' in F else '#ffffff', verts=24, bevel_r=0.04)
    transform(g, loc=(0, -2.55, 3.0), rot=(math.pi / 2, 0, 0))
    parts.append(g)
    parts.append(torus("gring", C, 0.45, 0.06, (0, 0, 0), F['brass'], maj_seg=24, min_seg=8))
    transform(parts[-1], loc=(0, -2.58, 3.0), rot=(math.pi / 2, 0, 0))
    parts.append(cyl("chimney", C, 0.35, 2.2, (1.0, 0.6, 6.4), F['dark'], verts=16))
    return done("SM_FacBoiler", parts)


def fac_crate():
    parts = [rbox("box", C, (1.0, 1.0, 1.0), (0, 0, 0.5), 0.04, F['wood'])]
    for ax in range(3):
        for s in (-1, 1):
            for t in (-1, 1):
                size = [1.04, 1.04, 1.04]
                size[ax] = 1.04
                o = [(1, 2), (0, 2), (0, 1)][ax]
                size[o[0]] = 0.1
                size[o[1]] = 0.1
                c = [0, 0, 0.5]
                c[o[0]] += s * 0.47
                c[o[1]] += t * 0.47
                parts.append(rbox("edge", C, tuple(size), tuple(c), 0.03, F['dark'], segments=1))
    for s in (-1, 1):
        d = rbox("diag", C, (0.04, 1.2, 0.1), (0, 0, 0), 0.0, '#8f5f38', segments=1)
        transform(d, loc=(s * 0.5, 0, 0.5), rot=(math.pi / 4, 0, 0))
        parts.append(d)
    return done("SM_FacCrate", parts)


def fac_barrel():
    parts = [cyl("barrel", C, 0.45, 1.1, (0, 0, 0.55), F['teal'], verts=32, bevel_r=0.05)]
    for z in (0.2, 0.9):
        parts.append(torus("hoop", C, 0.46, 0.035, (0, 0, z), F['dark'], maj_seg=32, min_seg=6))
    parts.append(rbox("hz", C, (0.6, 0.02, 0.2), (0, -0.45, 0.55), 0.0, F['hazard'], segments=1))
    return done("SM_FacBarrel", parts)


def fac_pipe():
    p = cyl("pipe", C, 0.4, 3.0, (0, 0, 0), F['copper'], verts=32, bevel_r=0.04)
    transform(p, loc=(0, 0, 0.4), rot=(math.pi / 2, 0, 0))
    parts = [p]
    for y in (-1.3, 0, 1.3):
        f = cyl("flange", C, 0.48, 0.15, (0, 0, 0), F['brass'], verts=32, bevel_r=0.03)
        transform(f, loc=(0, y, 0.4), rot=(math.pi / 2, 0, 0))
        parts.append(f)
    v = cyl("valve", C, 0.25, 0.05, (0, 0, 1.0), F['red'], verts=20)
    parts.append(v)
    parts.append(cyl("stem", C, 0.05, 0.25, (0, 0, 0.85), F['dark'], verts=8))
    return done("SM_FacPipe", parts)


def fac_cog():
    g = gear("cog", 0.75, 0.92, 14, 0.3, -0.15, F['brass'])
    transform(g, rot=(math.pi / 2, 0, 0))
    transform(g, loc=(0, 0, 0.95))
    hub = cyl("hub", C, 0.25, 0.4, (0, 0, 0), F['copper'], verts=20)
    transform(hub, loc=(0, 0, 0.95), rot=(math.pi / 2, 0, 0))
    base = rbox("base", C, (0.6, 1.2, 0.15), (0, 0, 0.075), 0.04, F['dark'])
    return done("SM_FacCog", [g, hub, base])


def fac_lift():
    parts = [rbox("plate", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.08, F['iron'])]
    for i in range(6):
        parts.append(rbox("grate", C, (2.6, 0.08, 0.03), (0, -1.25 + i * 0.5, 0.0), 0.0, F['dark'], segments=1))
    for s in (-1, 1):
        parts.append(rbox("hz", C, (3.0, 0.15, 0.06), (0, s * 1.42, 0.0), 0.0, F['hazard'], segments=1))
    return done("SM_FacLift", parts)


def fac_chimney():
    parts = [cyl("stack", C, 1.8, 22.0, (0, 0, 11.0), F['brick'], verts=24, radius2=1.4)]
    for z in (6, 12, 18):
        parts.append(torus("band", C, 1.75 - z * 0.017, 0.15, (0, 0, z), F['dark'], maj_seg=24, min_seg=8))
    parts.append(cyl("top", C, 1.7, 1.0, (0, 0, 22.3), F['dark'], verts=24, bevel_r=0.1))
    return done("SM_FacChimney", parts)


def fac_shed():
    parts = [rbox("walls", C, (14.0, 10.0, 7.0), (0, 0, 3.5), 0.15, '#d98a6a')]
    for i in range(3):  # sawtooth roof
        x0 = -7 + i * 14 / 3
        w = wedge("roof", C, 14 / 3, 10.2, 2.5, F['iron'], radius=0.05, x0=x0)
        transform(w, loc=(0, 0, 7.0))
        parts.append(w)
        gl = rbox("glass", C, (0.1, 9.0, 2.2), (x0 + 14 / 3 - 0.06, 0, 8.2), 0.0, F['glass'], segments=1)
        parts.append(gl)
    for k in range(4):
        parts.append(rbox("win", C, (1.6, 0.1, 1.8), (-5 + k * 3.3, -5.02, 4.0), 0.05, F['glass'], segments=1))
    parts.append(rbox("door", C, (3.0, 0.1, 3.6), (4.8, -5.03, 1.8), 0.05, F['dark']))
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
    ring = torus("ring", C, 3.7, 0.3, (0, 0, 0), F['brass'], maj_seg=48, min_seg=10)
    parts.append(ring)
    ob = done("SM_FacWallGear", parts)
    return ob


def steam_puff():
    rng = random.Random(9)
    parts = []
    for i in range(7):
        r = rng.uniform(1.2, 2.2)
        parts.append(sphere("puff", C, r, (rng.uniform(-2, 2), rng.uniform(-1.5, 1.5), rng.uniform(0, 3.5)), F['steam'], seg=40, rings=20))
    return done("SM_FacSteam", parts)


# ---------------- build everything ----------------
toy_tile(); toy_fence()
toy_block("SM_ToyBase", (8.0, 8.0, 1.5), T['blue'], T['blue'])
toy_block("SM_ToyTop", (3.0, 3.0, 1.5), T['red'], T['red'])
toy_block("SM_ToyPlatform", (4.0, 10.0, 2.5), T['purple'], T['purple'])
toy_block("SM_ToyBrick", (2.0, 1.0, 1.0), T['orange'], T['orange'])
toy_ramp("SM_ToySlide", 6.0, 3.0, 1.5, T['yellow'])
toy_ramp("SM_ToySlideHigh", 8.0, 3.0, 2.5, T['yellow'])
toy_cube("SM_ToyCubeA", T['red']); toy_cube("SM_ToyCubeB", T['blue']); toy_cube("SM_ToyCubeC", T['green'])
toy_ball(); toy_pad()
toy_crayon("SM_ToyCrayonRed", T['red']); toy_crayon("SM_ToyCrayonBlue", T['blue']); toy_crayon("SM_ToyCrayonGreen", T['green'])
toy_bear(); toy_rings(); toy_duck(); toy_wall(); toy_rocket()

ice_tile(); ice_fence(); ice_plateau(); ice_ramp(); ice_pillars(); ice_snowman(); ice_block(); ice_igloo(); ice_floe(); ice_mountain()
pine("SM_IcePine", 8.0)

beach_tile(); beach_pool(); beach_fence(); beach_tower(); beach_slide(); beach_pier(); beach_pier_ramp(); beach_ball(); beach_castle()
beach_surf("SM_BeachSurfA", B['teal'], B['white']); beach_surf("SM_BeachSurfB", B['orange'], B['yellow'])
beach_float(); beach_palm("SM_BeachPalm"); beach_umbrella("SM_BeachUmbrella", B['red'], B['white']); beach_umbrella("SM_BeachUmbrella2", B['blue'], B['yellow'])
beach_raft(); beach_island(); beach_lighthouse()

fac_tile(); fac_fence(); fac_gear_platform(); fac_platform(); fac_catwalk(); fac_ramp(); fac_ramp_low(); fac_boiler(); fac_crate()
fac_barrel(); fac_pipe(); fac_cog(); fac_lift(); fac_chimney(); fac_shed(); fac_wallgear(); steam_puff()

for name, ob in ASSETS.items():
    export_fbx(ob, os.path.join(OUT, name + ".fbx"))
print("exported", len(ASSETS))
for name, ob in ASSETS.items():
    print(name, len(ob.data.polygons), tuple(round(x, 2) for x in ob.dimensions))
