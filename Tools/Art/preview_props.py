"""Render a contact sheet of the map props per theme (headless, no window).

  blender -b --factory-startup -P Tools/Art/preview_props.py -- [Candy Toy Ice Beach Factory] [--dir FBX_folder]
Output: Tools/Art/preview/props_<Theme>.png  (all props of the theme in a grid, 3/4 view, same scale)
"""
import bpy, os, sys, math
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
src = os.path.join(HERE, 'FBX')
if '--dir' in argv:
    src = os.path.join(HERE, argv[argv.index('--dir') + 1])
OUT = os.path.join(HERE, 'preview')
os.makedirs(OUT, exist_ok=True)
PREFIX = {'Candy': 'SM_Candy', 'Toy': 'SM_Toy', 'Ice': 'SM_Ice', 'Beach': 'SM_Beach', 'Factory': 'SM_Fac'}
themes = [a for a in argv if a in PREFIX] or list(PREFIX)
suffix = '_' + os.path.basename(src) if '--dir' in argv else ''


def render_theme(theme):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    files = sorted(f for f in os.listdir(src) if f.startswith(PREFIX[theme]) and f.endswith('.fbx'))
    objs = []
    for f in files:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.fbx(filepath=os.path.join(src, f), axis_forward='X', axis_up='Z')
        new = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
        if not new:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for o in new:
            o.select_set(True)
        bpy.context.view_layer.objects.active = new[0]
        if len(new) > 1:
            bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.parent = None
        ob.location = (0, 0, 0)
        objs.append(ob)
    bpy.context.view_layer.update()
    # grid layout by size
    cols = math.ceil(math.sqrt(len(objs)))
    # Each prop scaled to the same cell size so shapes can be judged (not true relative scale).
    cell = 10.0
    for i, o in enumerate(objs):
        m = max(o.dimensions.x, o.dimensions.y, o.dimensions.z, 0.01)
        o.scale = (8.0 / m,) * 3
        o.location = ((i % cols) * cell, -(i // cols) * cell, 0)
    bpy.context.view_layer.update()
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'VERTEX'
    sh.show_object_outline = True
    sh.show_shadows = True
    sc.display.render_aa = '8'
    sc.world = bpy.data.worlds.new('W')
    sc.world.color = (0.85, 0.9, 0.95)
    sc.render.resolution_x, sc.render.resolution_y = 1800, 1400
    sc.view_settings.view_transform = 'Standard'
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c = (lo + hi) / 2
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = max(hi.x - lo.x, hi.y - lo.y) * 1.25
    d = Vector((-1, -1.2, 1.1)).normalized()
    cam.location = c + d * 300
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_end = 2000
    sc.render.filepath = os.path.join(OUT, f'props_{theme}{suffix}.png')
    bpy.ops.render.render(write_still=True)
    print('PREVIEW', theme, len(objs), sc.render.filepath)


for t in themes:
    render_theme(t)
