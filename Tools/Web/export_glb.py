"""Convert the map props (Tools/Art/FBX/*.fbx) into one .glb per theme for the web version.

Run headless:  blender.exe -b --factory-startup -P Tools/Web/export_glb.py
Output:        Web/client/models/<Theme>.glb   (one node per prop, named SM_xxx, origin at the prop pivot)

Coordinates: the FBX files were written with axis_forward='X', axis_up='Z', so importing them back with the
same axes restores the original Blender coordinates (metres, Z up). The glTF exporter then writes Y-up:
glTF = (bx, bz, -by). Because UE sees Blender +Y as -Y, that equals (ueX, ueZ, ueY) / 100, which is the
mapping the web client uses everywhere.
"""
import bpy, os, sys, json

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
FBX_DIR = os.path.join(ROOT, 'Tools', 'Art', 'FBX')
OUT_DIR = os.path.join(ROOT, 'Web', 'client', 'models')
os.makedirs(OUT_DIR, exist_ok=True)

THEMES = {
    'Candy': ['SM_Candy'],
    'Toy': ['SM_Toy'],
    'Ice': ['SM_Ice'],
    'Beach': ['SM_Beach'],
    'Factory': ['SM_Fac'],
}
SHARED = ['SM_CandyCloud']  # every theme uses the clouds


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_prop(name):
    path = os.path.join(FBX_DIR, name + '.fbx')
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path, axis_forward='X', axis_up='Z', use_custom_normals=True)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    for o in new:
        if o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    if not meshes:
        raise RuntimeError('no mesh in ' + name)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.parent = None
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.name = name
    ob.data.name = name
    # One plain material per prop that uses the vertex colours, so the exporter writes COLOR_0.
    ob.data.materials.clear()
    mat = bpy.data.materials.new(name + '_M')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    attr = nt.nodes.new('ShaderNodeVertexColor')
    if ob.data.color_attributes:
        attr.layer_name = ob.data.color_attributes[0].name
        ob.data.color_attributes.active_color = ob.data.color_attributes[0]
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    ob.data.materials.append(mat)
    return ob


def main():
    files = sorted(f[:-4] for f in os.listdir(FBX_DIR) if f.lower().endswith('.fbx'))
    report = {}
    for theme, prefixes in THEMES.items():
        clear()
        names = [f for f in files if any(f.startswith(p) for p in prefixes)]
        names += [s for s in SHARED if s not in names]
        if theme != 'Candy':
            # Candy props a theme reuses (only the clouds today).
            pass
        dims = {}
        for n in names:
            ob = import_prop(n)
            d = ob.dimensions
            dims[n] = [round(d.x, 3), round(d.y, 3), round(d.z, 3)]
        out = os.path.join(OUT_DIR, theme + '.glb')
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True,
                                  export_yup=True, export_apply=True, export_vertex_color='ACTIVE',
                                  export_all_vertex_colors=False, export_normals=True,
                                  export_texcoords=False, export_materials='EXPORT',
                                  export_draco_mesh_compression_enable=False)
        report[theme] = {'file': out, 'size': os.path.getsize(out), 'props': dims}
        print('GLB', theme, len(names), 'props', os.path.getsize(out), 'bytes')
    with open(os.path.join(OUT_DIR, 'props_report.json'), 'w') as f:
        json.dump(report, f, indent=1)


main()
