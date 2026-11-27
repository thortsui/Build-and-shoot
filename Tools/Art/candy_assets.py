"""Builds every candy map prop and exports Tools/Art/FBX/SM_*.fbx. Run inside Blender 4.2+:
    blender --background --python Tools/Art/candy_assets.py
(or exec() it from Blender's Python console). Then run Tools/ImportArt.bat."""
import math, random, os
ART = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else r"D:\Documents\ThorWorkSpace\Build and shoot\Tools\Art"
exec(open(os.path.join(ART, "candy_lib.py"), encoding="utf-8").read())

OUT = os.path.join(ART, "FBX")
os.makedirs(OUT, exist_ok=True)

P = dict(pink='#ff86bd', hot='#ff4f9a', cream='#fff4e2', white='#ffffff', mint='#6fe0bf', sky='#79c6ff',
         lemon='#ffe066', lav='#b99cff', orange='#ffa64d', choc='#7a4632', biscuit='#eab273', red='#ff5a62',
         teal='#3cc8c8', grape='#9b6bff', lime='#a8e85a', berry='#e0457b')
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


def sprinkle(coll, x, y, z, rng, length=0.12, r=0.025):
    s = cyl("spr", coll, r, length, (0, 0, 0), rng.choice(SPRINKLES), verts=8, bevel_r=0.012, segments=2)
    transform(s, loc=(x, y, z + r), rot=(0, math.pi / 2, rng.uniform(0, math.pi)))
    return s


# ---------------- Floor tile: 5 x 5 m, top at z=0, 0.5 m thick, soft rounded edge (white: tinted in UE) ----------------
def tile():
    t = rbox("tile", C, (4.96, 4.96, 0.5), (0, 0, -0.25), 0.12, P['white'], segments=4)
    # subtle inset pattern: four rounded studs (flush, purely visual seams)
    parts = [t]
    return done("SM_CandyTile", parts)


# ---------------- Boundary fence segment: 5 m long (along Y), 1 m thick, 4 m high ----------------
def fence():
    rng = random.Random(3)
    parts = []
    body = rbox("body", C, (0.9, 5.0, 3.3), (0, 0, 1.65), 0.3, P['pink'])
    parts.append(body)
    # cream frosting top rail
    rail = rbox("rail", C, (1.05, 5.02, 0.55), (0, 0, 3.55), 0.27, P['cream'])
    parts.append(rail)
    # frosting drips down both faces
    for side in (-1, 1):
        for i in range(7):
            y = -2.2 + i * 0.73 + rng.uniform(-0.15, 0.15)
            h = rng.uniform(0.35, 0.8)
            d = sphere("drip", C, 0.16, (side * 0.47, y, 3.3 - h / 2), P['cream'], scale=(0.6, 1.0, h / 0.32 * 1.0), seg=16, rings=10)
            parts.append(d)
    # candy-cane post at the +Y end
    post_parts = []
    for k in range(9):
        c = cyl("post", C, 0.42, 0.45, (0, 2.5, 0.225 + k * 0.45), P['red'] if k % 2 == 0 else P['white'], verts=32, bevel_r=0.04)
        parts.append(c)
    cap = sphere("cap", C, 0.46, (0, 2.5, 4.05), P['lemon'], seg=24, rings=12)
    parts.append(cap)
    # base trim
    parts.append(rbox("trim", C, (1.0, 5.0, 0.3), (0, 0, 0.15), 0.12, P['hot']))
    return done("SM_CandyFence", parts)


# ---------------- Centre cake: radius 4.5 m, top at 1.5 m ----------------
def cake():
    rng = random.Random(7)
    parts = []
    parts.append(cyl("sponge", C, 4.5, 1.2, (0, 0, 0.6), P['pink'], verts=96, bevel_r=0.12))
    parts.append(cyl("jam", C, 4.53, 0.14, (0, 0, 0.62), P['berry'], verts=96, bevel_r=0.05))
    parts.append(cyl("cream", C, 4.56, 0.32, (0, 0, 1.34), P['cream'], verts=96, bevel_r=0.14))
    # drips around the edge
    for i in range(36):
        a = 2 * math.pi * i / 36 + rng.uniform(-0.04, 0.04)
        h = rng.uniform(0.25, 0.75)
        r = 4.52
        d = sphere("drip", C, 0.2, (r * math.cos(a), r * math.sin(a), 1.25 - h / 2), P['cream'],
                   scale=(0.7, 0.7, h / 0.4), seg=16, rings=10)
        parts.append(d)
    # pearl balls along the base
    for i in range(40):
        a = 2 * math.pi * i / 40
        parts.append(sphere("pearl", C, 0.16, (4.55 * math.cos(a), 4.55 * math.sin(a), 0.14), P['white'], seg=12, rings=8))
    # flat sprinkles on top (visual only, 5 cm high)
    for i in range(140):
        rr = 4.0 * math.sqrt(rng.random())
        a = rng.uniform(0, 2 * math.pi)
        parts.append(sprinkle(C, rr * math.cos(a), rr * math.sin(a), 1.5 - 0.01, rng))
    return done("SM_CandyCake", parts)


# ---------------- Ramps (rise along +X, top end flush with the platform) ----------------
def ramp(name, length, width, height):
    parts = []
    parts.append(wedge("wafer", C, length, width - 0.3, height, P['biscuit'], radius=0.06))
    # chocolate rails on both sides
    for side in (-1, 1):
        r = wedge("rail", C, length, 0.22, height + 0.18, P['choc'], radius=0.08)
        transform(r, loc=(0, side * (width / 2 - 0.11), 0))
        parts.append(r)
    # wafer grooves (thin darker strips, flush with surface)
    slope = math.atan2(height, length)
    n = int(length / 0.6)
    for i in range(1, n):
        x = i * length / n
        g = rbox("groove", C, (0.06, width - 0.4, 0.02), (0, 0, 0), 0.0, '#c98d52')
        transform(g, loc=(x, 0, x / length * height + 0.004), rot=(0, -slope, 0))
        parts.append(g)
    return done(name, parts)


# ---------------- Corner platform: 6 x 6 m, 3 m high (jelly block with cream top) ----------------
def block(name, body, accent):
    rng = random.Random(sum(map(ord, name)))
    parts = []
    parts.append(rbox("jelly", C, (6.0, 6.0, 2.75), (0, 0, 1.375), 0.45, body))
    parts.append(rbox("cream", C, (6.08, 6.08, 0.4), (0, 0, 2.8), 0.2, P['cream']))
    for side in range(4):
        for i in range(8):
            t = -2.6 + i * 0.74 + rng.uniform(-0.12, 0.12)
            h = rng.uniform(0.3, 0.9)
            x, y = [(3.02, t), (-3.02, t), (t, 3.02), (t, -3.02)][side]
            sx, sy = (0.55, 1.0) if side < 2 else (1.0, 0.55)
            parts.append(sphere("drip", C, 0.18, (x, y, 2.68 - h / 2), P['cream'], scale=(sx, sy, h / 0.36), seg=16, rings=10))
    # gummy dots on the sides
    for side in range(4):
        for i in range(3):
            for j in range(2):
                t = -1.8 + i * 1.8
                z = 0.7 + j * 1.0
                x, y = [(3.0, t), (-3.0, t), (t, 3.0), (t, -3.0)][side]
                parts.append(sphere("dot", C, 0.22, (x, y, z), accent, scale=(0.5, 0.5, 0.5) if False else (1, 1, 1), seg=16, rings=10))
    for i in range(90):
        parts.append(sprinkle(C, rng.uniform(-2.7, 2.7), rng.uniform(-2.7, 2.7), 3.0 - 0.01, rng))
    return done(name, parts)


# ---------------- Covers ----------------
def gumdrop(name, color):
    parts = [sphere("drop", C, 1.0, (0, 0, 0), color, scale=(1.0, 1.0, 1.0), seg=40, rings=20)]
    # keep the top half, flatten into a gumdrop 1 m high, 2 m wide
    import bmesh as _bm
    ob = parts[0]
    bm = _bm.new(); bm.from_mesh(ob.data)
    for v in bm.verts:
        if v.co.z < 0:
            v.co.z = 0
    _bm.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bm.to_mesh(ob.data); bm.free()
    transform(ob, scale=(1, 1, 1.05))
    paint(ob, color)
    # sugar crystals
    rng = random.Random(11)
    for i in range(60):
        a = rng.uniform(0, 2 * math.pi); el = rng.uniform(0.1, 1.4)
        p = (math.cos(a) * math.cos(el) * 0.99, math.sin(a) * math.cos(el) * 0.99, math.sin(el) * 1.04)
        c = rbox("sugar", C, (0.06, 0.06, 0.06), p, 0.015, P['white'], segments=1)
        parts.append(c)
    return done(name, parts)


def marshmallow(name):
    # 1 x 3 x 1 m soft pillow bar, two-tone swirl stripes
    parts = [rbox("mm", C, (1.0, 3.0, 1.0), (0, 0, 0.5), 0.35, P['white'], segments=5)]
    for i in range(5):
        y = -1.2 + i * 0.6
        s = rbox("stripe", C, (1.02, 0.18, 1.02), (0, y, 0.5), 0.3, P['pink'], segments=4)
        parts.append(s)
    return done(name, parts)


def cupcake():
    # 2 x 2 m footprint, wrapper to 1.0 m, frosting swirl to 1.6 m
    parts = []
    rng = random.Random(5)
    wrap = cyl("wrap", C, 0.85, 0.95, (0, 0, 0.475), P['sky'], verts=24, radius2=1.0, bevel_r=0.03)
    parts.append(wrap)
    for i in range(12):
        a = 2 * math.pi * i / 12
        r = rbox("pleat", C, (0.08, 0.18, 0.96), (0, 0, 0), 0.03, P['white'])
        transform(r, loc=(0.93 * math.cos(a), 0.93 * math.sin(a), 0.48), rot=(0, -0.16, a))
        transform(r, loc=(0, 0, 0))
        parts.append(r)
    for k, (R, z) in enumerate([(0.92, 1.05), (0.75, 1.27), (0.55, 1.45), (0.33, 1.58)]):
        parts.append(torus("swirl", C, R * 0.72, R * 0.32, (0, 0, z), P['pink'], maj_seg=40, min_seg=14))
    parts.append(sphere("cherry", C, 0.2, (0, 0, 1.78), P['red'], seg=20, rings=10))
    for i in range(50):
        a = rng.uniform(0, 2 * math.pi); r = rng.uniform(0.2, 0.95); z = 1.05 + (0.95 - r) * 0.65 + 0.16
        parts.append(sprinkle(C, r * math.cos(a), r * math.sin(a), z, rng, length=0.09, r=0.02))
    return done("SM_CandyCupcake", parts)


# ---------------- Moving biscuit platform: 3 x 3 m, 0.4 m thick, top at z=0 ----------------
def biscuit():
    rng = random.Random(9)
    parts = [rbox("cookie", C, (3.0, 3.0, 0.4), (0, 0, -0.2), 0.18, P['biscuit'], segments=5)]
    parts.append(rbox("icing", C, (2.5, 2.5, 0.05), (0, 0, 0.0), 0.02, P['lemon'], segments=2))
    for i in range(12):
        x, y = rng.uniform(-1.3, 1.3), rng.uniform(-1.3, 1.3)
        if abs(x) < 1.2 and abs(y) < 1.2:
            continue
        parts.append(sphere("chip", C, 0.1, (x, y, -0.02), P['choc'], scale=(1, 1, 0.6), seg=10, rings=6))
    # side chips
    for side in range(4):
        for i in range(4):
            t = -1.1 + i * 0.73
            x, y = [(1.5, t), (-1.5, t), (t, 1.5), (t, -1.5)][side]
            parts.append(sphere("chip", C, 0.09, (x, y, -0.2), P['choc'], seg=10, rings=6))
    return done("SM_CandyBiscuit", parts)


# ---------------- Decorations (outside the fence / sky; no collision) ----------------
def lollipop(name, colors, height=10.0, r=2.4):
    parts = [cyl("stick", C, 0.22, height, (0, 0, height / 2), P['white'], verts=20, bevel_r=0.05)]
    # spiral disc: concentric rings in alternating colours, slightly bulged
    n = 7
    for i in range(n):
        rr = r * (n - i) / n
        c = cyl("disc", C, rr, 0.55 + i * 0.04, (0, 0, 0), colors[i % len(colors)], verts=64, bevel_r=0.18, segments=3)
        transform(c, loc=(0, 0, height + r * 0.9), rot=(math.pi / 2, 0, 0))
        parts.append(c)
    parts.append(torus("bow", C, 0.45, 0.16, (0, 0, height - 0.2), P['hot'], maj_seg=24, min_seg=10))
    return done(name, parts)


def donut():
    rng = random.Random(21)
    parts = [torus("dough", C, 3.0, 1.4, (0, 0, 0), P['biscuit'], maj_seg=64, min_seg=24)]
    icing = torus("icing", C, 3.0, 1.46, (0, 0, 0.12), P['pink'], maj_seg=64, min_seg=24, scale_z=0.75)
    # keep icing only on top half
    import bmesh as _bm
    bm = _bm.new(); bm.from_mesh(icing.data)
    _bm.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < 0.25], context='FACES')
    bm.to_mesh(icing.data); bm.free()
    parts.append(icing)
    for i in range(110):
        a = rng.uniform(0, 2 * math.pi); b = rng.uniform(0.2, math.pi - 0.2)
        R = 3.0 + 1.48 * math.cos(b)
        p = (R * math.cos(a), R * math.sin(a), 0.12 + 1.1 * math.sin(b))
        s = sprinkle(C, 0, 0, 0, rng, length=0.35, r=0.06)
        transform(s, loc=p)
        parts.append(s)
    ob = done("SM_CandyDonut", parts)
    return ob


def cloud():
    rng = random.Random(4)
    parts = []
    for i in range(9):
        x = rng.uniform(-4.5, 4.5); y = rng.uniform(-1.5, 1.5)
        r = rng.uniform(1.6, 2.8) * (1.0 - abs(x) / 9.0)
        parts.append(sphere("puff", C, r, (x, y, r * 0.5), P['white'], seg=48, rings=24))
    parts.append(sphere("base", C, 1.0, (0, 0, 0.6), P['white'], scale=(5.2, 2.0, 0.9), seg=64, rings=24))
    return done("SM_CandyCloud", parts)


def icecream():
    parts = [cyl("cone", C, 0.15, 7.0, (0, 0, 3.5), P['biscuit'], verts=32, radius2=2.0)]
    for k, (col, z) in enumerate([(P['pink'], 7.6), (P['mint'], 9.3), (P['cream'], 10.9)]):
        parts.append(sphere("scoop", C, 2.1 - k * 0.2, (0, 0, z), col, seg=32, rings=16))
    parts.append(sphere("cherry", C, 0.45, (0, 0, 12.6), P['red'], seg=20, rings=10))
    return done("SM_CandyIceCream", parts)


def hill():
    # rolling pastel hill for the area outside the fence (top of mesh 0..6 m), 30 x 30 m
    import bmesh as _bm
    bm = _bm.new()
    _bm.ops.create_grid(bm, x_segments=40, y_segments=40, size=15.0)
    for v in bm.verts:
        d = math.sqrt(v.co.x ** 2 + v.co.y ** 2) / 15.0
        v.co.z = max(0.0, 6.0 * math.cos(min(d, 1.0) * math.pi / 2) ** 2) - 0.3
    ob = _obj_from_bm(bm, "hill", C)
    paint_fn(ob, lambda p, n: '#8ee6b8' if p.z < 3.5 else '#b4f0cf')
    return done("SM_CandyHill", [ob])


tile()
fence()
cake()
ramp("SM_CandyRampLow", 6.0, 3.0, 1.5)
ramp("SM_CandyRampHigh", 8.0, 3.0, 3.0)
block("SM_CandyBlockMint", P['mint'], P['lemon'])
block("SM_CandyBlockLav", P['lav'], P['pink'])
block("SM_CandyBlockLemon", P['lemon'], P['sky'])
block("SM_CandyBlockSky", P['sky'], P['lemon'])
gumdrop("SM_CandyGumdrop", P['orange'])
marshmallow("SM_CandyMarshmallow")
cupcake()
biscuit()
lollipop("SM_CandyLollipop", [P['hot'], P['white'], P['lemon'], P['white']])
lollipop("SM_CandyLollipop2", [P['teal'], P['white'], P['lav'], P['white']], height=13.0, r=3.0)
donut()
cloud()
icecream()
hill()

for name, ob in ASSETS.items():
    export_fbx(ob, os.path.join(OUT, name + ".fbx"))
    print(name, len(ob.data.polygons), "faces", tuple(round(x, 2) for x in ob.dimensions))
