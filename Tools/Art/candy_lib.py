"""Helpers for building the candy-style map props in Blender (meters, Z up).

Every prop is built from simple parts; each part gets a flat vertex colour (attribute "Col"),
then the parts are joined into one object named after the asset. Exported as FBX for UE.
"""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix

COL = "Col"

# Art style. 'lowpoly' (2026-11-27, user: Shell Shockers-like look) = faceted, flat-shaded, few segments,
# one-step chamfers instead of round bevels. 'smooth' = the original rounded candy look.
# Same sizes either way, so gameplay collision is unaffected. Override with env BAS_ART_STYLE=smooth.
LOWPOLY = os.environ.get('BAS_ART_STYLE', 'lowpoly') != 'smooth'


def _lp_segs(n, div, lo):
    return max(lo, int(round(n / div))) if LOWPOLY else n


def srgb(h):
    """'#rrggbb' -> (r,g,b,1) in 0..1 (stored as sRGB byte colours)."""
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)) + (1.0,)


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def collection(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


def _obj_from_bm(bm, name, coll):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def paint(ob, color):
    me = ob.data
    if COL in me.color_attributes:
        me.color_attributes.remove(me.color_attributes[COL])
    a = me.color_attributes.new(COL, 'BYTE_COLOR', 'CORNER')
    c = srgb(color) if isinstance(color, str) else color
    for d in a.data:
        d.color_srgb = c
    me.color_attributes.active_color = a
    return ob


def paint_fn(ob, fn):
    """Per-corner colour from fn(world_position, normal) -> '#hex'."""
    me = ob.data
    if COL in me.color_attributes:
        me.color_attributes.remove(me.color_attributes[COL])
    a = me.color_attributes.new(COL, 'BYTE_COLOR', 'CORNER')
    for poly in me.polygons:
        if LOWPOLY:  # one flat colour per face (sampled at its centre): no blends across facets
            c = srgb(fn(poly.center, poly.normal))
            for li in poly.loop_indices:
                a.data[li].color_srgb = c
            continue
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            a.data[li].color_srgb = srgb(fn(v, poly.normal))
    me.color_attributes.active_color = a
    return ob


def apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def bevel(ob, width, segments=4):
    if LOWPOLY:  # a single chamfer: hard, toy-like faceted edge
        segments = 1
        width = min(width * 0.6, 0.18)
    m = ob.modifiers.new("Bevel", 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'NONE'
    m.profile = 0.5
    apply_mods(ob)
    return ob


def subsurf(ob, levels=2):
    if LOWPOLY:
        levels = min(levels, 1)
    m = ob.modifiers.new("Sub", 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    apply_mods(ob)
    return ob


def rbox(name, coll, size, center, radius, color, segments=4):
    """Rounded box: size (x,y,z), center (x,y,z)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(center)
    ob = _obj_from_bm(bm, name, coll)
    r = min(radius, min(size) * 0.49)
    if r > 0:
        bevel(ob, r, segments)
    return paint(ob, color)


def cyl(name, coll, radius, depth, center, color, verts=48, bevel_r=0.0, segments=3, radius2=None):
    verts = _lp_segs(verts, 5, 6)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts,
                          radius1=radius, radius2=radius if radius2 is None else radius2, depth=depth)
    for v in bm.verts:
        v.co += Vector(center)
    ob = _obj_from_bm(bm, name, coll)
    if bevel_r > 0:
        bevel(ob, bevel_r, segments)
    return paint(ob, color)


def sphere(name, coll, radius, center, color, scale=(1, 1, 1), seg=32, rings=16):
    seg, rings = _lp_segs(seg, 4, 6), _lp_segs(rings, 3, 4)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=radius)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(center)
    ob = _obj_from_bm(bm, name, coll)
    return paint(ob, color)


def torus(name, coll, major, minor, center, color, maj_seg=48, min_seg=16, scale_z=1.0):
    maj_seg, min_seg = _lp_segs(maj_seg, 3, 8), _lp_segs(min_seg, 3, 4)
    bm = bmesh.new()
    verts = []
    for i in range(maj_seg):
        a = 2 * math.pi * i / maj_seg
        ring = []
        for j in range(min_seg):
            b = 2 * math.pi * j / min_seg
            r = major + minor * math.cos(b)
            ring.append(bm.verts.new((r * math.cos(a) + center[0], r * math.sin(a) + center[1],
                                      minor * math.sin(b) * scale_z + center[2])))
        verts.append(ring)
    for i in range(maj_seg):
        for j in range(min_seg):
            a, b = verts[i][j], verts[(i + 1) % maj_seg][j]
            c, d = verts[(i + 1) % maj_seg][(j + 1) % min_seg], verts[i][(j + 1) % min_seg]
            bm.faces.new((a, b, c, d))
    ob = _obj_from_bm(bm, name, coll)
    return paint(ob, color)


def wedge(name, coll, length, width, height, color, radius=0.08, x0=0.0):
    """Ramp rising along +X from (x0, z=0) to (x0+length, z=height); bottom at z=0."""
    bm = bmesh.new()
    hw = width / 2
    p = [(x0, -hw, 0), (x0 + length, -hw, 0), (x0 + length, -hw, height),
         (x0, hw, 0), (x0 + length, hw, 0), (x0 + length, hw, height)]
    v = [bm.verts.new(q) for q in p]
    bm.faces.new((v[0], v[1], v[2]))
    bm.faces.new((v[3], v[5], v[4]))
    bm.faces.new((v[0], v[3], v[4], v[1]))
    bm.faces.new((v[1], v[4], v[5], v[2]))
    bm.faces.new((v[0], v[2], v[5], v[3]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _obj_from_bm(bm, name, coll)
    if radius > 0:
        bevel(ob, radius, 3)
    return paint(ob, color)


def transform(ob, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    M = Matrix.Translation(loc) @ (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')) \
        @ Matrix.Diagonal((scale[0], scale[1], scale[2], 1))
    ob.data.transform(M)
    ob.data.update()
    return ob


def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    if LOWPOLY:
        for poly in ob.data.polygons:
            poly.use_smooth = False
    else:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    return ob


def export_fbx(ob, path):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    old = ob.location.copy()
    ob.location = (0, 0, 0)
    bpy.ops.export_scene.fbx(filepath=path, use_selection=True, apply_unit_scale=True,
                             apply_scale_options='FBX_SCALE_UNITS', object_types={'MESH'},
                             mesh_smooth_type='FACE', colors_type='SRGB', use_mesh_modifiers=True,
                             add_leaf_bones=False, bake_anim=False, axis_forward='X', axis_up='Z')
    ob.location = old


# ---------------------------------------------------------------------------------------------
# 2026-11-28 map look upgrade helpers (faceted low-poly shapes; one flat colour per face)
# ---------------------------------------------------------------------------------------------
def paint_faces(ob, colors):
    """colors[i] = '#hex' for polygon i (in creation order)."""
    me = ob.data
    if COL in me.color_attributes:
        me.color_attributes.remove(me.color_attributes[COL])
    a = me.color_attributes.new(COL, 'BYTE_COLOR', 'CORNER')
    for poly in me.polygons:
        c = srgb(colors[min(poly.index, len(colors) - 1)])
        for li in poly.loop_indices:
            a.data[li].color_srgb = c
    me.color_attributes.active_color = a
    return ob


def sweep(name, coll, pts, radius, color_fn, sides=8, caps=True, radii=None):
    """Tube along a polyline (parallel-transported frame, so hooks and arcs do not twist).
    color_fn(i) -> colour of the segment between pts[i] and pts[i+1] (caps use the end segments)."""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    bm = bmesh.new()
    rings, u_prev = [], None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if u_prev is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            u = t.cross(ref).normalized()
        else:
            u = (u_prev - t * u_prev.dot(t)).normalized()
        w = t.cross(u)
        u_prev = u
        r = radii[i] if radii else radius
        rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * k / sides) + w * math.sin(2 * math.pi * k / sides)) * r)
                      for k in range(sides)])
    cols = []
    for i in range(n - 1):
        for k in range(sides):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]))
            cols.append(color_fn(i))
    if caps:
        bm.faces.new(list(reversed(rings[0])))
        cols.append(color_fn(0))
        bm.faces.new(rings[-1])
        cols.append(color_fn(n - 2))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = _obj_from_bm(bm, name, coll)
    return paint_faces(ob, cols)


def ico(name, coll, radius, center, color, scale=(1, 1, 1), subdiv=1, jitter=0.0, seed=0, flat_bottom=None):
    """Faceted icosphere (clouds, rocks, snow lumps). jitter = random radial noise (fraction of radius).
    flat_bottom: clamp vertices below this local z (before scale) to it."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    for v in bm.verts:
        if jitter:
            v.co *= 1.0 + rng.uniform(-jitter, jitter)
        if flat_bottom is not None and v.co.z < flat_bottom:
            v.co.z = flat_bottom
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(center)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    ob = _obj_from_bm(bm, name, coll)
    return paint(ob, color)


def crystal(name, coll, r, h, color, tip=0.32, sides=6, loc=(0, 0, 0), rot=(0, 0, 0), tip_color=None):
    """Hexagonal ice crystal: prism with a pointed pyramid tip, base at z=0 (before loc/rot)."""
    body = cyl(name, coll, r, h * (1 - tip), (0, 0, h * (1 - tip) / 2), color, verts=sides * 5)
    cap = cyl(name, coll, r, h * tip, (0, 0, h * (1 - tip) + h * tip / 2), tip_color or color, verts=sides * 5, radius2=0.0)
    for o in (body, cap):
        transform(o, loc=loc, rot=rot)
    return [body, cap]


def box(name, coll, size, center, color):
    return rbox(name, coll, size, center, 0.0, color)
