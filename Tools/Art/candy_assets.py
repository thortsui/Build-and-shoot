"""Builds every candy map prop and exports Tools/Art/FBX/SM_*.fbx. Run inside Blender 4.2+:
    blender --background --python Tools/Art/candy_assets.py
(or exec() it from Blender's Python console). Then run Tools/ImportArt.bat.

2026-11-28: look upgraded after Tools/Art/Refs/map_Candy.png (warm cream / peach, golden sponge with white icing
drips, red-and-white candy canes, pastel gumdrops, swirl lollipops, faceted clouds). Sizes unchanged."""
import math, random, os, bmesh
ART = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"D:\Documents\ThorWorkSpace\Build and shoot\Tools\Art"
exec(open(os.path.join(ART, "candy_lib.py"), encoding="utf-8").read())

OUT = os.path.join(ART, "FBX")
os.makedirs(OUT, exist_ok=True)

P = dict(pink='#ff9cc4', hot='#ff5f9e', cream='#fff3e0', icing='#fffaf3', white='#ffffff', mint='#8fe3b0', sky='#8fd3ff',
         lemon='#ffe07a', lav='#c7a6f0', orange='#ffb070', choc='#7a4632', choc2='#5e3424', biscuit='#e3a868',
         cracker='#dca066', crackerd='#b97d45', sponge='#c98a55', sponge2='#b47442', red='#e8414e', teal='#5cc8c8',
         waffle='#ecb86e', waffled='#c98a45', berry='#e0457b', peach='#ffc9a0', jam='#d94a6a')
SPRINKLES = ['#ff5a62', '#ffe066', '#79c6ff', '#6fe0bf', '#b99cff', '#ffffff', '#ffa64d']

clear_scene()
C = collection("Candy")
ASSETS = {}
slot = [0]


def done(name, parts):
    ob = join(name, parts)
    ob.location = (slot[0] * 12.0, 0, 0)
    slot[0] += 1
    ASSETS[name] = ob
    return ob


def sprinkle(coll, x, y, z, rng, length=0.16, r=0.025):
    """Flat low-poly sprinkle: a tiny box lying on the surface (12 triangles)."""
    s = rbox("spr", coll, (length, r * 2, r * 1.6), (0, 0, 0), 0.0, rng.choice(SPRINKLES))
    transform(s, loc=(x, y, z + r * 0.8), rot=(0, 0, rng.uniform(0, math.pi)))
    return s


def drip(x, y, ztop, h, w, color, flat_axis):
    """Icing drip hanging from ztop: faceted teardrop, flattened against the face (flat_axis 'x' or 'y')."""
    sx, sy = (0.55, 1.0) if flat_axis == 'x' else (1.0, 0.55)
    return sphere("drip", C, w, (x, y, ztop - h / 2), color, scale=(sx, sy, h / (2 * w)), seg=8, rings=4)


def cane(y, x=0.0, h=3.6, r=0.16, hook=0.34, toward=1):
    """Candy cane standing at (x, y): straight shaft to h, then a hook curving toward +Y (toward=1) or -Y."""
    pts = [(x, y, 0.0)]
    n = int(h / 0.3)
    for i in range(1, n + 1):
        pts.append((x, y, h * i / n))
    for k in range(1, 7):
        a = math.pi - math.pi * k / 6
        pts.append((x, y + toward * (hook + hook * math.cos(a)), h + hook * math.sin(a)))
    pts.append((x, y + toward * 2 * hook, h - 0.22))
    return sweep("cane", C, pts, r, lambda i: P['red'] if i % 2 == 0 else P['white'], sides=6)


# ---------------- Floor tile: 5 x 5 m, top at z=0, 0.5 m thick (white: tinted per tile) ----------------
def tile():
    return done("SM_CandyTile", [rbox("tile", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.12, P['white'], segments=4)])


# ---------------- Boundary fence segment: 5 m long (along Y), 1 m thick, 4 m high ----------------
def fence():
    rng = random.Random(3)
    parts = [rbox("plinth", C, (1.0, 5.0, 0.45), (0, 0, 0.225), 0.1, P['waffle'])]
    for side in (-1, 1):  # waffle grooves on the plinth faces
        for i in range(5):
            parts.append(box("groove", C, (0.02, 0.06, 0.4), (side * 0.5, -2.0 + i, 0.225), P['waffled']))
    parts.append(rbox("wall", C, (0.7, 5.0, 1.75), (0, 0, 0.45 + 0.875), 0.12, P['pink']))
    parts.append(rbox("icing", C, (0.9, 5.02, 0.36), (0, 0, 2.3), 0.14, P['icing']))
    for side in (-1, 1):
        for i in range(6):
            y = -2.15 + i * 0.86 + rng.uniform(-0.12, 0.12)
            parts.append(drip(side * 0.4, y, 2.2, rng.uniform(0.35, 0.8), 0.15, P['icing'], 'x'))
        for i in range(4):  # gumball dots on the wall faces
            parts.append(sphere("dot", C, 0.13, (side * 0.36, -1.9 + i * 1.25, 1.05), [P['mint'], P['lemon'], P['sky'], P['lav']][i],
                                scale=(0.5, 1, 1), seg=8, rings=4))
    for k in range(5):  # candy canes every metre, hooks above the wall
        parts.append(cane(-2.0 + k * 1.0))
    parts.append(rbox("rail", C, (0.12, 5.0, 0.12), (0, 0, 3.05), 0.04, P['white']))
    return done("SM_CandyFence", parts)


# ---------------- Centre cake: radius 4.5 m, top at 1.5 m ----------------
def cake():
    rng = random.Random(7)
    parts = []
    parts.append(cyl("base", C, 4.5, 0.55, (0, 0, 0.275), P['sponge2'], verts=110, bevel_r=0.06))
    parts.append(cyl("fill", C, 4.52, 0.14, (0, 0, 0.6), P['cream'], verts=110, bevel_r=0.04))
    parts.append(cyl("jam", C, 4.53, 0.06, (0, 0, 0.7), P['jam'], verts=110))
    parts.append(cyl("sponge", C, 4.5, 0.5, (0, 0, 0.97), P['sponge'], verts=110, bevel_r=0.06))
    parts.append(cyl("icing", C, 4.58, 0.3, (0, 0, 1.35), P['icing'], verts=110, bevel_r=0.1))
    for i in range(26):
        a = 2 * math.pi * i / 26 + rng.uniform(-0.05, 0.05)
        h = rng.uniform(0.35, 0.9)
        r = 4.53
        d = sphere("drip", C, 0.22, (0, 0, 0), P['icing'], scale=(0.55, 1.0, h / 0.44), seg=8, rings=4)
        transform(d, loc=(r * math.cos(a), r * math.sin(a), 1.25 - h / 2), rot=(0, 0, a))
        parts.append(d)
    for i in range(30):  # pearls along the base
        a = 2 * math.pi * i / 30
        parts.append(sphere("pearl", C, 0.17, (4.55 * math.cos(a), 4.55 * math.sin(a), 0.15),
                            [P['pink'], P['white'], P['mint'], P['lemon']][i % 4], seg=8, rings=4))
    for i in range(80):  # flat sprinkles on top
        rr = 4.1 * math.sqrt(rng.random())
        a = rng.uniform(0, 2 * math.pi)
        parts.append(sprinkle(C, rr * math.cos(a), rr * math.sin(a), 1.5 - 0.012, rng))
    return done("SM_CandyCake", parts)


# ---------------- Ramps (rise along +X, top end flush with the platform): waffle-cone slabs ----------------
def ramp(name, length, width, height):
    parts = [wedge("wafer", C, length, width - 0.3, height, P['waffle'], radius=0.06)]
    for side in (-1, 1):
        r = wedge("rail", C, length, 0.22, height + 0.18, P['choc'], radius=0.08)
        transform(r, loc=(0, side * (width / 2 - 0.11), 0))
        parts.append(r)
    slope = math.atan2(height, length)
    slen = math.hypot(length, height)
    n = int(length / 0.5)
    for i in range(1, n):  # cross grooves
        x = i * length / n
        g = box("groove", C, (0.05, width - 0.4, 0.02), (0, 0, 0), P['waffled'])
        transform(g, loc=(x, 0, x / length * height + 0.004), rot=(0, -slope, 0))
        parts.append(g)
    for j in range(1, 5):  # long grooves -> waffle grid
        y = -(width - 0.4) / 2 + j * (width - 0.4) / 5
        g = box("groove", C, (slen - 0.1, 0.05, 0.02), (0, 0, 0), P['waffled'])
        transform(g, loc=(length / 2, y, height / 2 + 0.004), rot=(0, -slope, 0))
        parts.append(g)
    return done(name, parts)


# ---------------- Corner platform: 6 x 6 m, 3 m high: graham-cracker layer cake, coloured icing top ----------------
def block(name, accent, accent2):
    rng = random.Random(sum(map(ord, name)))
    parts = []
    layers = [(0.0, 0.7, P['cracker']), (0.7, 0.95, accent2), (0.95, 1.65, P['cracker']), (1.65, 1.9, P['cream']),
              (1.9, 2.6, P['cracker'])]
    for z0, z1, col in layers:
        filling = col != P['cracker']
        parts.append(rbox("layer", C, (5.92 if filling else 6.0,) * 2 + (z1 - z0,), (0, 0, (z0 + z1) / 2), 0.06 if filling else 0.12, col))
    parts.append(rbox("icing", C, (6.1, 6.1, 0.42), (0, 0, 2.79), 0.18, accent))
    for side in range(4):
        for i in range(7):
            t = -2.55 + i * 0.85 + rng.uniform(-0.12, 0.12)
            h = rng.uniform(0.35, 1.0)
            x, y = [(3.02, t), (-3.02, t), (t, 3.02), (t, -3.02)][side]
            parts.append(drip(x, y, 2.66, h, 0.2, accent, 'x' if side < 2 else 'y'))
        for layer_z in (0.35, 1.3, 2.25):  # cracker docking holes
            for i in range(4):
                t = -2.1 + i * 1.4
                x, y = [(3.0, t), (-3.0, t), (t, 3.0), (t, -3.0)][side]
                sx, sy = (0.04, 0.12) if side < 2 else (0.12, 0.04)
                parts.append(box("hole", C, (sx, sy, 0.12), (x, y, layer_z), P['crackerd']))
    for i in range(50):
        parts.append(sprinkle(C, rng.uniform(-2.7, 2.7), rng.uniform(-2.7, 2.7), 3.0 - 0.012, rng))
    return done(name, parts)


# ---------------- Covers ----------------
def gumdrop(name, color):
    """Faceted bell-shaped gumdrop, 2 m wide, ~1 m high. Near-white so each instance can be tinted."""
    ob = sphere("drop", C, 1.0, (0, 0, 0), color, seg=40, rings=16)
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for v in bm.verts:
        if v.co.z < 0:
            v.co.z = 0
        else:  # narrow toward the top: bell / gumdrop profile
            k = 1.0 - 0.18 * v.co.z
            v.co.x *= k; v.co.y *= k
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bm.to_mesh(ob.data); bm.free()
    transform(ob, scale=(0.97, 0.97, 1.0))
    paint(ob, color)
    parts = [ob]
    rng = random.Random(11)
    for i in range(26):  # sugar crystals
        a = rng.uniform(0, 2 * math.pi); el = rng.uniform(0.15, 1.3)
        k = 1.0 - 0.18 * math.sin(el)
        p = (math.cos(a) * math.cos(el) * 0.97 * k, math.sin(a) * math.cos(el) * 0.97 * k, math.sin(el) * 1.0)
        parts.append(rbox("sugar", C, (0.07, 0.07, 0.07), p, 0.0, P['white']))
    return done(name, parts)


def marshmallow(name):
    # 1 x 3 x 1 m soft pillow bar, pink / lilac stripes on white
    parts = [rbox("mm", C, (1.0, 3.0, 1.0), (0, 0, 0.5), 0.3, P['white'], segments=3)]
    for i, col in enumerate([P['pink'], P['lav'], P['pink'], P['lav'], P['pink']]):
        y = -1.2 + i * 0.6
        parts.append(rbox("stripe", C, (1.02, 0.16, 1.02), (0, y, 0.5), 0.28, col, segments=2))
    return done(name, parts)


def cupcake():
    # 2 x 2 m footprint, wrapper to 1.0 m, frosting swirl to ~1.6 m
    parts = []
    rng = random.Random(5)
    parts.append(cyl("wrap", C, 0.85, 0.95, (0, 0, 0.475), P['sky'], verts=60, radius2=1.0))
    for i in range(12):
        a = 2 * math.pi * i / 12
        r = box("pleat", C, (0.06, 0.12, 0.92), (0, 0, 0), '#d6f0ff')
        transform(r, loc=(0.93 * math.cos(a), 0.93 * math.sin(a), 0.47), rot=(0, 0.16, a))
        parts.append(r)
    for k, (R, z) in enumerate([(0.95, 1.05), (0.78, 1.27), (0.58, 1.46), (0.36, 1.6)]):
        parts.append(torus("swirl", C, R * 0.72, R * 0.32, (0, 0, z), P['cream'] if k % 2 == 0 else '#ffe9ef', maj_seg=36, min_seg=12))
    parts.append(sphere("cherry", C, 0.2, (0, 0, 1.8), P['red'], seg=12, rings=6))
    for i in range(22):
        a = rng.uniform(0, 2 * math.pi); r = rng.uniform(0.25, 0.9); z = 1.05 + (0.95 - r) * 0.65 + 0.2
        parts.append(sprinkle(C, r * math.cos(a), r * math.sin(a), z, rng, length=0.12, r=0.022))
    return done("SM_CandyCupcake", parts)


# ---------------- Moving biscuit platform: 3 x 3 m, 0.4 m thick, top at z=0 ----------------
def biscuit():
    parts = [rbox("cookie", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.14, P['cracker'], segments=2)]
    parts.append(rbox("icing", C, (2.5, 2.5, 0.05), (0, 0, 0.0), 0.02, P['pink'], segments=1))
    for i in range(3):
        for j in range(3):  # docking holes on the icing
            parts.append(box("hole", C, (0.12, 0.12, 0.03), (-0.8 + i * 0.8, -0.8 + j * 0.8, 0.03), '#ffffff'))
    for side in range(4):  # side holes
        for i in range(4):
            t = -1.1 + i * 0.73
            x, y = [(1.5, t), (-1.5, t), (t, 1.5), (t, -1.5)][side]
            sx, sy = (0.04, 0.1) if side < 2 else (0.1, 0.04)
            parts.append(box("hole", C, (sx, sy, 0.1), (x, y, -0.2), P['crackerd']))
    return done("SM_CandyBiscuit", parts)


# ---------------- Decorations (outside the fence / sky; no collision) ----------------
def swirl_disc(r, thick, a, b, arms=3, twist=0.13, rings=7, sectors=30):
    """Flat disc (axis = Y) painted with a two-colour spiral, one colour per facet."""
    bm = bmesh.new()
    cols = []

    def grid_at(y):
        g = [[bm.verts.new((0, y, 0))]]
        for i in range(1, rings + 1):
            rr = r * i / rings
            g.append([bm.verts.new((rr * math.cos(2 * math.pi * k / sectors), y, rr * math.sin(2 * math.pi * k / sectors)))
                      for k in range(sectors)])
        return g

    def spiral(i, k):
        f = arms * (k + 0.5) / sectors + twist * (i - 0.5)  # pinwheel arms curling outward
        return a if (f % 1.0) < 0.5 else b

    rims = []
    for y, flip in ((thick / 2, False), (-thick / 2, True)):
        g = grid_at(y)
        for k in range(sectors):
            f = [g[0][0], g[1][k], g[1][(k + 1) % sectors]]
            bm.faces.new(f[::-1] if flip else f); cols.append(spiral(1, k))
        for i in range(1, rings):
            for k in range(sectors):
                f = [g[i][k], g[i + 1][k], g[i + 1][(k + 1) % sectors], g[i][(k + 1) % sectors]]
                bm.faces.new(f[::-1] if flip else f); cols.append(spiral(i + 1, k))
        rims.append(g[rings])
    top, bot = rims
    for k in range(sectors):
        bm.faces.new((top[k], top[(k + 1) % sectors], bot[(k + 1) % sectors], bot[k])); cols.append(a if k % 2 else b)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _obj_from_bm(bm, "disc", C)
    return paint_faces(ob, cols)


def lollipop(name, a, b, height=10.0, r=2.4):
    parts = [cyl("stick", C, 0.22, height, (0, 0, height / 2), P['white'], verts=30)]
    d = swirl_disc(r, 0.6, a, b)
    transform(d, loc=(0, 0, height + r * 0.9))
    parts.append(d)
    parts.append(torus("bow", C, 0.45, 0.16, (0, 0, height - 0.2), P['hot'], maj_seg=24, min_seg=10))
    return done(name, parts)


def donut():
    rng = random.Random(21)
    parts = [torus("dough", C, 3.0, 1.4, (0, 0, 0), P['biscuit'], maj_seg=60, min_seg=24)]
    icing = torus("icing", C, 3.0, 1.46, (0, 0, 0.12), P['pink'], maj_seg=60, min_seg=24, scale_z=0.75)
    bm = bmesh.new(); bm.from_mesh(icing.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < 0.25], context='FACES')
    bm.to_mesh(icing.data); bm.free()
    parts.append(icing)
    for i in range(45):
        a = rng.uniform(0, 2 * math.pi); bb = rng.uniform(0.3, math.pi - 0.3)
        R = 3.0 + 1.46 * math.cos(bb)
        s = rbox("spr", C, (0.45, 0.12, 0.1), (0, 0, 0), 0.0, rng.choice(SPRINKLES))
        transform(s, loc=(R * math.cos(a), R * math.sin(a), 0.12 + 1.1 * math.sin(bb) + 0.05), rot=(0, 0, rng.uniform(0, math.pi)))
        parts.append(s)
    return done("SM_CandyDonut", parts)


def cloud():
    """Chunky faceted cloud (shared by every theme). White, tinted per theme."""
    parts = []
    puffs = [(-3.2, 0, 1.0, 1.7), (-1.4, 0.3, 1.6, 2.4), (0.9, -0.2, 1.9, 2.7), (3.1, 0.2, 1.2, 1.9), (0.2, 1.2, 1.0, 1.8),
             (-0.6, -1.1, 0.9, 1.7), (4.6, -0.1, 0.7, 1.2)]
    for i, (x, y, z, r) in enumerate(puffs):
        parts.append(ico("puff", C, r, (x, y, z), P['white'], subdiv=1, jitter=0.08, seed=i, flat_bottom=-r * 0.45))
    return done("SM_CandyCloud", parts)


def icecream():
    parts = [cyl("cone", C, 0.15, 7.0, (0, 0, 3.5), P['waffle'], verts=40, radius2=2.0)]
    for k, z in enumerate((2.0, 3.6, 5.2)):  # waffle bands on the cone
        rr = 0.15 + (2.0 - 0.15) * z / 7.0
        parts.append(torus("band", C, rr + 0.01, 0.06, (0, 0, z), P['waffled'], maj_seg=24, min_seg=6))
    for k, (col, z) in enumerate([(P['pink'], 7.6), (P['mint'], 9.3), (P['cream'], 10.9)]):
        parts.append(ico("scoop", C, 2.1 - k * 0.2, (0, 0, z), col, subdiv=2, jitter=0.03, seed=k))
    parts.append(sphere("cherry", C, 0.45, (0, 0, 12.6), P['red'], seg=12, rings=6))
    return done("SM_CandyIceCream", parts)


def hill():
    # rolling hill for the area outside the fence (top of mesh 0..6 m), 30 x 30 m. White: tinted per instance.
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=18, y_segments=18, size=15.0)
    rng = random.Random(2)
    for v in bm.verts:
        d = math.sqrt(v.co.x ** 2 + v.co.y ** 2) / 15.0
        v.co.z = max(0.0, 6.0 * math.cos(min(d, 1.0) * math.pi / 2) ** 2) - 0.3 + (rng.uniform(-0.25, 0.25) if d < 0.9 else 0)
    ob = _obj_from_bm(bm, "hill", C)
    paint_fn(ob, lambda p, n: '#ffffff' if p.z < 3.0 else '#f3f3f3')
    return done("SM_CandyHill", [ob])


tile()
fence()
cake()
ramp("SM_CandyRampLow", 6.0, 3.0, 1.5)
ramp("SM_CandyRampHigh", 8.0, 3.0, 3.0)
block("SM_CandyBlockMint", P['mint'], P['cream'])
block("SM_CandyBlockLav", P['lav'], P['pink'])
block("SM_CandyBlockLemon", P['lemon'], P['cream'])
block("SM_CandyBlockSky", P['sky'], P['pink'])
gumdrop("SM_CandyGumdrop", '#f4f4f4')
marshmallow("SM_CandyMarshmallow")
cupcake()
biscuit()
lollipop("SM_CandyLollipop", P['hot'], P['white'])
lollipop("SM_CandyLollipop2", P['teal'], P['white'], height=13.0, r=3.0)
donut()
cloud()
icecream()
hill()

for name, ob in ASSETS.items():
    export_fbx(ob, os.path.join(OUT, name + ".fbx"))
    print(name, len(ob.data.polygons), "faces", tuple(round(x, 2) for x in ob.dimensions))
