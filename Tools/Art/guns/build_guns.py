"""Build the gun models from Tools/Art/guns/gun_<id>.py, render previews, export for both games.

Run headless (from the project root):
  "C:/Program Files/Blender Foundation/Blender 4.2/blender.exe" -b --factory-startup -P Tools/Art/guns/build_guns.py -- AR Pistol
  ... -- --all            build every gun that has a gun_<id>.py, then the lineup and the exports

Per gun:   Tools/Art/guns/preview/<id>_side.png, <id>_34.png, <id>_top.png, <id>_front.png + report line
--all:     preview/lineup.png (all guns, same scale), Web/client/models/Guns.glb,
           Tools/Art/FBX/Guns/SM_Gun_<id>.fbx, preview/report.json

Each gun_<id>.py defines:
  COLORS = {'body': '#hex', 'accent': '#hex'}        (optional: per-gun main/second colour)
  def build(L): ... return [parts]                   (L = gun_lib; see the contract at the top of gun_lib.py)
"""
import bpy, os, sys, json, math, importlib.util
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PREV = os.path.join(HERE, 'preview')
FBX = os.path.join(ROOT, 'Tools', 'Art', 'FBX', 'Guns')
GLB = os.path.join(ROOT, 'Web', 'client', 'models', 'Guns.glb')
sys.path.insert(0, HERE)
import gun_lib as L  # noqa: E402

ORDER = ['AR', 'BR', 'Burst', 'SMG', 'Vector', 'LMG', 'Shotgun', 'DMR', 'Sniper', 'Pistol', 'Revolver']


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    L._count[0] = 0


def load_module(gid):
    path = os.path.join(HERE, f'gun_{gid}.py')
    spec = importlib.util.spec_from_file_location(f'gun_{gid}', path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def make_material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = 0.55
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = L.COL
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


def build_gun(gid, offset=(0, 0, 0)):
    """Build one gun into the current scene; returns (object, info)."""
    mod = load_module(gid)
    pal = dict(L.PALETTE)
    pal.update(getattr(mod, 'COLORS', {}))
    saved = dict(L.PALETTE)
    L.PALETTE.update(pal)
    try:
        parts = [p for p in mod.build(L) if p is not None]
    finally:
        L.PALETTE.clear()
        L.PALETTE.update(saved)
    if not parts:
        raise RuntimeError(gid + ': build() returned no parts')
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    name = 'SM_Gun_' + gid
    ob.name = name
    ob.data.name = name
    # Faceted low-poly look: every face flat.
    for poly in ob.data.polygons:
        poly.use_smooth = False
    ob.data.materials.clear()
    ob.data.materials.append(make_material(name + '_M'))
    xs = [v.co.x for v in ob.data.vertices]
    ys = [v.co.y for v in ob.data.vertices]
    zs = [v.co.z for v in ob.data.vertices]
    mz = getattr(mod, 'MUZZLE', None) or (max(xs), 0.0, L.BORE_Z)
    muzzle = bpy.data.objects.new(name + '_Muzzle', None)
    bpy.context.scene.collection.objects.link(muzzle)
    muzzle.location = Vector(mz)
    muzzle.parent = ob
    ob.location = Vector(offset)
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    info = {'id': gid, 'tris': tris, 'length_m': round(max(xs) - min(xs), 3), 'height_m': round(max(zs) - min(zs), 3),
            'width_m': round(max(ys) - min(ys), 3), 'x_range': [round(min(xs), 3), round(max(xs), 3)],
            'z_range': [round(min(zs), 3), round(max(zs), 3)], 'muzzle': [round(c, 3) for c in mz]}
    return ob, info


# ---------------------------------------------------------------------------------------------
# Preview renders (Workbench: flat vertex colours + outline, white background)
# ---------------------------------------------------------------------------------------------
def setup_render(res):
    sc = bpy.context.scene
    try:
        sc.render.engine = 'BLENDER_WORKBENCH'
    except TypeError as e:
        print('engine:', e)
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'VERTEX'
    sh.show_object_outline = True
    sh.object_outline_color = (0.1, 0.08, 0.12)
    sh.show_cavity = True
    sh.cavity_type = 'WORLD'
    sh.show_shadows = False
    sc.display.render_aa = '8'
    if not sc.world:
        sc.world = bpy.data.worlds.new('W')
    sc.world.color = (1, 1, 1)
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'Standard'


def bounds(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi


def camera(kind, lo, hi, res):
    sc = bpy.context.scene
    cam_data = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    c = (lo + hi) / 2
    size = hi - lo
    aspect = res[0] / res[1]
    if kind == '34':
        cam_data.type = 'PERSP'
        cam_data.lens = 50
        d = max(size.x, size.z * aspect) * 1.5 + 0.2
        direction = Vector((-0.55, 0.75, 0.35)).normalized()  # from the left side, a bit behind and above
        cam.location = c + direction * d
    else:
        cam_data.type = 'ORTHO'
        if kind == 'side':   # right side of the gun (from -Y), muzzle to the right
            cam.location = c + Vector((0, -5, 0))
            w, h = size.x, size.z
        elif kind == 'top':  # from above, muzzle to the right
            cam.location = c + Vector((0, 0, 5))
            w, h = size.x, size.y
        else:                # front: looking down the barrel
            cam.location = c + Vector((5, 0, 0))
            w, h = size.y, size.z
        # ortho_scale spans the longer side of the image.
        cam_data.ortho_scale = (max(w, h * aspect) if aspect >= 1 else max(h, w / aspect)) * 1.12 + 0.02
    look = (c - cam.location).normalized()
    up = Vector((0, 1, 0)) if kind == 'top' else Vector((0, 0, 1))
    if kind == 'top':
        # muzzle (+X) to the right on screen: camera right = +X, camera up = +Y
        cam.rotation_euler = (0, 0, 0)
    else:
        cam.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    cam_data.clip_end = 100
    return cam


def render(path, kind, objs, res=(1400, 600)):
    setup_render(res)
    lo, hi = bounds(objs)
    cam = camera(kind, lo, hi, res)
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)


def previews(gid, ob):
    os.makedirs(PREV, exist_ok=True)
    objs = [ob]
    render(os.path.join(PREV, f'{gid}_side.png'), 'side', objs)
    render(os.path.join(PREV, f'{gid}_34.png'), '34', objs, (1400, 800))
    render(os.path.join(PREV, f'{gid}_top.png'), 'top', objs, (1400, 400))
    render(os.path.join(PREV, f'{gid}_front.png'), 'front', objs, (600, 600))


def export_all(ids):
    """All guns at the origin in one scene -> Guns.glb (web) and one FBX per gun (Unreal)."""
    reset()
    infos = []
    objs = []
    for gid in ids:
        ob, info = build_gun(gid)
        objs.append(ob)
        infos.append(info)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', use_selection=True, export_yup=True,
                              export_apply=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
                              export_normals=True, export_texcoords=False, export_materials='EXPORT')
    os.makedirs(FBX, exist_ok=True)
    for ob in objs:
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.export_scene.fbx(filepath=os.path.join(FBX, ob.name + '.fbx'), use_selection=True, apply_unit_scale=True,
                                 apply_scale_options='FBX_SCALE_UNITS', object_types={'MESH'}, mesh_smooth_type='FACE',
                                 colors_type='SRGB', use_mesh_modifiers=True, add_leaf_bones=False, bake_anim=False,
                                 axis_forward='X', axis_up='Z')
    print('GLB', GLB, os.path.getsize(GLB), 'bytes')
    return infos


def lineup(ids):
    """All guns stacked top to bottom at the same scale (side view) -> preview/lineup.png."""
    reset()
    objs = []
    z = 0.0
    for gid in ids:
        ob, info = build_gun(gid)
        top = info['z_range'][1]
        ob.location = (0, 0, z - top)
        z = z - (info['z_range'][1] - info['z_range'][0]) - 0.06
        objs.append(ob)
    bpy.context.view_layer.update()
    render(os.path.join(PREV, 'lineup.png'), 'side', objs, (1400, 1800))


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    have = [g for g in ORDER if os.path.exists(os.path.join(HERE, f'gun_{g}.py'))]
    do_all = '--all' in argv
    ids = have if do_all or not [a for a in argv if not a.startswith('--')] else [a for a in argv if not a.startswith('--')]
    report = []
    for gid in ids:
        reset()
        ob, info = build_gun(gid)
        bpy.context.view_layer.update()
        if '--no-render' not in argv:
            previews(gid, ob)
        report.append(info)
        print('GUN', json.dumps(info))
    if do_all:
        lineup(ids)
        export_all(ids)
        with open(os.path.join(PREV, 'report.json'), 'w') as f:
            json.dump(report, f, indent=1)


main()
