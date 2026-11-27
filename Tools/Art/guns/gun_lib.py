"""Low-poly helpers for the gun models (Blender 4.2, metres, Z up).

GUN CONTRACT (see Tools/Art/guns/STYLE.md for the look):
  * +X = muzzle direction, +Z = up, +Y = the gun's left side. The gun is symmetric about Y=0 unless a
    part (bolt handle, ejection port, charging handle) is on one side.
  * Origin (0,0,0) = where the shooting hand holds: the top-front of the pistol grip, just behind the
    trigger. The game puts the hand here.
  * Bore line (barrel centre) at Z = BORE_Z. The muzzle tip is the largest X of the model.
  * Every part is coloured with a flat vertex colour (no textures). Use the palette names in PALETTE.
  * Build parts with the helpers below, then return them from build(); build_guns.py joins them into
    one object SM_Gun_<id>, adds the muzzle marker, and exports.

All helper sizes are in metres. Colours are palette names ('body', 'dark', ...) or '#rrggbb'.
"""
import bpy, bmesh, math
from mathutils import Vector, Matrix

COL = "Col"
BORE_Z = 0.035

# Shared palette. 'body' and 'accent' are per gun (set by build_guns.py from GUN_COLORS before build()).
PALETTE = {
    'dark': '#3a3542',      # metal parts: barrel, bolt, sights, trigger, magazine base
    'darker': '#26222c',    # bore opening, deep recesses
    'grip': '#4a4352',      # grips, rubber, pads
    'metal': '#8c8798',     # bright metal accents: bolt handle, cylinder, rails
    'wood': '#b8743f',      # wood furniture (rifle 2 / shotgun / revolver grips)
    'wood_dark': '#8a522a',
    'white': '#f4f0f6',
    'body': '#ff7fb6',
    'accent': '#ffd166',
}


def color_of(c):
    if isinstance(c, (tuple, list)):
        return tuple(c) + ((1.0,) if len(c) == 3 else ())
    h = PALETTE.get(c, c).lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)) + (1.0,)


_coll = None
_count = [0]


def set_collection(c):
    global _coll
    _coll = c


def _new_obj(bm, name):
    _count[0] += 1
    nm = f"{name or 'part'}_{_count[0]}"
    me = bpy.data.meshes.new(nm)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nm, me)
    (_coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def paint(ob, color):
    me = ob.data
    if COL in me.color_attributes:
        me.color_attributes.remove(me.color_attributes[COL])
    a = me.color_attributes.new(COL, 'BYTE_COLOR', 'CORNER')
    c = color_of(color)
    for d in a.data:
        d.color_srgb = c
    me.color_attributes.active_color = a
    return ob


def _chamfer(bm, amount):
    """One-segment bevel on every edge: the faceted, low-poly 'cut corner' look."""
    if amount <= 0:
        return
    bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=amount, offset_type='OFFSET',
                    segments=1, profile=0.5, affect='EDGES', clamp_overlap=True)


def _finish(bm, name, color, loc, rot):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _new_obj(bm, name)
    transform(ob, loc=loc, rot=rot)
    return paint(ob, color)


def box(size, center=(0, 0, 0), color='body', chamfer=0.003, rot=(0, 0, 0), name='box'):
    """Box of size (x, y, z) centred at center; chamfer = cut-corner size in metres (0 = sharp)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    _chamfer(bm, min(chamfer, min(size) * 0.45))
    return _finish(bm, name, color, center, rot)


def tube(radius, length, start=(0, 0, BORE_Z), color='dark', sides=8, radius2=None, axis='X', chamfer=0.0,
         rot=(0, 0, 0), name='tube'):
    """Prism/cylinder with `sides` faces (8 = octagonal low-poly barrel) from `start` along +axis.
    radius2 tapers the far end. axis: 'X' (default, along the barrel), 'Y' or 'Z'."""
    bm = bmesh.new()
    r2 = radius if radius2 is None else radius2
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=sides, radius1=radius, radius2=r2, depth=length)
    # create_cone is centred on Z; rotate one flat side up (looks better for octagons) and move to +Z from 0.
    for v in bm.verts:
        v.co = Matrix.Rotation(math.pi / sides, 3, 'Z') @ v.co
        v.co.z += length / 2
    _chamfer(bm, chamfer)
    R = {'X': Matrix.Rotation(math.pi / 2, 3, 'Y'), 'Y': Matrix.Rotation(-math.pi / 2, 3, 'X'), 'Z': Matrix.Identity(3)}[axis]
    for v in bm.verts:
        v.co = R @ v.co
    return _finish(bm, name, color, start, rot)


def profile(points, width, y=0.0, color='body', chamfer=0.003, rot=(0, 0, 0), name='profile'):
    """Side-view silhouette: `points` = [(x, z), ...] polygon (any order around, may be concave),
    extruded `width` across Y, centred at y. This is the main tool: receivers, stocks, grips,
    curved magazines, trigger guards (draw the outline as one polygon)."""
    bm = bmesh.new()
    hw = width / 2
    vs = [bm.verts.new((x, -hw, z)) for x, z in points]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.y += width
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _chamfer(bm, min(chamfer, width * 0.4))
    # Concave caps must be triangulated properly before export (ear clipping keeps the shape).
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], quad_method='BEAUTY', ngon_method='EAR_CLIP')
    return _finish(bm, name, color, (0, y, 0), rot)


def top_profile(points, height, z=0.0, color='body', chamfer=0.003, name='top_profile'):
    """Top-view silhouette: points = [(x, y), ...] extruded `height` along Z, bottom at z."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z)) for x, y in points]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z += height
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _chamfer(bm, min(chamfer, height * 0.4))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], quad_method='BEAUTY', ngon_method='EAR_CLIP')
    return _finish(bm, name, color, (0, 0, 0), (0, 0, 0))


def ring(radius, thickness, width, center=(0, 0, 0), color='dark', sides=10, axis='Y', name='ring'):
    """Flat ring (washer) around `axis`: trigger guard loops, sling loops, scope rings."""
    bm = bmesh.new()
    outer, inner = [], []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        c, s = math.cos(a), math.sin(a)
        outer.append((radius * c, radius * s))
        inner.append(((radius - thickness) * c, (radius - thickness) * s))
    hw = width / 2
    vo0 = [bm.verts.new((x, z, -hw)) for x, z in outer]
    vo1 = [bm.verts.new((x, z, hw)) for x, z in outer]
    vi0 = [bm.verts.new((x, z, -hw)) for x, z in inner]
    vi1 = [bm.verts.new((x, z, hw)) for x, z in inner]
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((vo0[i], vo0[j], vo1[j], vo1[i]))
        bm.faces.new((vi0[j], vi0[i], vi1[i], vi1[j]))
        bm.faces.new((vo1[i], vo1[j], vi1[j], vi1[i]))
        bm.faces.new((vo0[j], vo0[i], vi0[i], vi0[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    R = {'Z': Matrix.Identity(3), 'Y': Matrix.Rotation(math.pi / 2, 3, 'X'), 'X': Matrix.Rotation(math.pi / 2, 3, 'Y')}[axis]
    for v in bm.verts:
        v.co = R @ v.co
    return _finish(bm, name, color, center, (0, 0, 0))


def transform(ob, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    """Bake a transform into the mesh (rot in radians, XYZ order)."""
    M = Matrix.Translation(loc) @ (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')) \
        @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1))
    ob.data.transform(M)
    ob.data.update()
    return ob


def mirror_y(ob):
    """A copy of a part mirrored to the other side (Y -> -Y)."""
    c = ob.copy()
    c.data = ob.data.copy()
    (_coll or bpy.context.scene.collection).objects.link(c)
    c.data.transform(Matrix.Diagonal((1, -1, 1, 1)))
    c.data.flip_normals()
    c.data.update()
    return c


def deg(a):
    return math.radians(a)
