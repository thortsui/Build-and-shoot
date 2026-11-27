"""Imports every map prop (Tools/Art/FBX, made in Blender by Tools/Art/candy_assets.py and theme_assets.py)
and creates their material, headless (run via Tools/ImportArt.bat).

/Game/Props/Meshes/SM_*   static meshes with baked vertex colours (no Nanite)
/Game/Materials/M_Candy   lit material: vertex colour x "Color" param, soft toy-plastic sheen
"""
import os
import unreal

HERE = os.path.dirname(os.path.abspath(__file__))
FBX_DIR = os.path.join(HERE, "Art", "FBX")
DEST = "/Game/Props/Meshes"

tools = unreal.AssetToolsHelpers.get_asset_tools()
mel = unreal.MaterialEditingLibrary
eal = unreal.EditorAssetLibrary
MP = unreal.MaterialProperty


def import_meshes():
    tasks = []
    for f in sorted(os.listdir(FBX_DIR)):
        if not f.lower().endswith(".fbx"):
            continue
        t = unreal.AssetImportTask()
        t.filename = os.path.join(FBX_DIR, f)
        t.destination_path = DEST
        t.destination_name = os.path.splitext(f)[0]
        t.automated = True
        t.replace_existing = True
        t.save = True
        tasks.append(t)
    tools.import_asset_tasks(tasks)
    for t in tasks:
        path = DEST + "/" + t.destination_name
        mesh = unreal.load_asset(path)
        if not mesh:
            unreal.log_error("BASART failed " + path)
            continue
        # No Nanite: phones don't support it (they'd get a reduced fallback mesh), and these props are
        # light enough to draw at full detail everywhere.
        ns = mesh.get_editor_property("nanite_settings")
        if ns.enabled:
            ns.enabled = False
            mesh.set_editor_property("nanite_settings", ns)  # render data is rebuilt from this on load
            eal.save_asset(path, only_if_is_dirty=False)
            unreal.log("BASART nanite off %s -> %s" % (path, mesh.get_editor_property("nanite_settings").enabled))
        bb = mesh.get_bounding_box()
        unreal.log("BASART %s min=%s max=%s" % (path, bb.min, bb.max))


def make_candy_material():
    name = "M_Candy"
    path = "/Game/Materials/" + name
    if eal.does_asset_exist(path):
        eal.delete_asset(path)
    mat = tools.create_asset(name, "/Game/Materials", unreal.Material, unreal.MaterialFactoryNew())
    mat.set_editor_property("used_with_instanced_static_meshes", True)

    vc = mel.create_material_expression(mat, unreal.MaterialExpressionVertexColor, -900, 0)
    # Vertex colours come in as stored sRGB bytes: decode to linear.
    gamma = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -900, 150)
    gamma.set_editor_property("r", 2.2)
    pw = mel.create_material_expression(mat, unreal.MaterialExpressionPower, -700, 0)
    mel.connect_material_expressions(vc, "", pw, "Base")
    mel.connect_material_expressions(gamma, "", pw, "Exp")

    tint = mel.create_material_expression(mat, unreal.MaterialExpressionVectorParameter, -700, 200)
    tint.set_editor_property("parameter_name", "Color")
    tint.set_editor_property("default_value", unreal.LinearColor(1, 1, 1, 1))
    base = mel.create_material_expression(mat, unreal.MaterialExpressionMultiply, -500, 0)
    mel.connect_material_expressions(pw, "", base, "A")
    mel.connect_material_expressions(tint, "", base, "B")
    mel.connect_material_property(base, "", MP.MP_BASE_COLOR)

    rough = mel.create_material_expression(mat, unreal.MaterialExpressionScalarParameter, -500, 250)
    rough.set_editor_property("parameter_name", "Roughness")
    rough.set_editor_property("default_value", 0.38)
    mel.connect_material_property(rough, "", MP.MP_ROUGHNESS)

    spec = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -500, 350)
    spec.set_editor_property("r", 0.6)
    mel.connect_material_property(spec, "", MP.MP_SPECULAR)

    # Soft rim glow: makes rounded candy shapes read like glossy toys and lifts the shadows.
    fres = mel.create_material_expression(mat, unreal.MaterialExpressionFresnel, -700, 450)
    fres.set_editor_property("exponent", 3.0)
    fres.set_editor_property("base_reflect_fraction", 0.0)
    rim = mel.create_material_expression(mat, unreal.MaterialExpressionScalarParameter, -700, 600)
    rim.set_editor_property("parameter_name", "Rim")
    rim.set_editor_property("default_value", 0.35)
    m1 = mel.create_material_expression(mat, unreal.MaterialExpressionMultiply, -500, 450)
    mel.connect_material_expressions(fres, "", m1, "A")
    mel.connect_material_expressions(rim, "", m1, "B")
    # "SelfLit" adds a flat glow (used by the clouds so their undersides stay fluffy white).
    selflit = mel.create_material_expression(mat, unreal.MaterialExpressionScalarParameter, -700, 750)
    selflit.set_editor_property("parameter_name", "SelfLit")
    selflit.set_editor_property("default_value", 0.0)
    add = mel.create_material_expression(mat, unreal.MaterialExpressionAdd, -400, 600)
    mel.connect_material_expressions(m1, "", add, "A")
    mel.connect_material_expressions(selflit, "", add, "B")
    m2 = mel.create_material_expression(mat, unreal.MaterialExpressionMultiply, -300, 450)
    mel.connect_material_expressions(add, "", m2, "A")
    mel.connect_material_expressions(base, "", m2, "B")
    mel.connect_material_property(m2, "", MP.MP_EMISSIVE_COLOR)

    mel.recompile_material(mat)
    eal.save_asset(path, only_if_is_dirty=False)
    unreal.log("BASART created " + path)


make_candy_material()
if eal.does_directory_exist("/Game/Candy"):
    eal.delete_directory("/Game/Candy")  # old location
import sys
if "--material-only" not in sys.argv and not os.environ.get("BAS_MATERIAL_ONLY"):
    import_meshes()
unreal.log("BASART done")
