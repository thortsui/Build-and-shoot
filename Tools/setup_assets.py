"""Creates the few assets the game needs, headless (run via Tools/Setup.bat).

/Game/Materials/M_Solid    opaque lit, vector param "Color"
/Game/Materials/M_Unlit    opaque unlit (emissive), vector param "Color"
/Game/Materials/M_Preview  translucent unlit, "Color" + scalar "Opacity"
/Game/Maps/Arena           empty level (the arena is built by code at runtime)
"""
import unreal

tools = unreal.AssetToolsHelpers.get_asset_tools()
mel = unreal.MaterialEditingLibrary
eal = unreal.EditorAssetLibrary
MP = unreal.MaterialProperty


def make_material(name, unlit=False, translucent=False):
    path = "/Game/Materials/" + name
    if eal.does_asset_exist(path):
        eal.delete_asset(path)
    mat = tools.create_asset(name, "/Game/Materials", unreal.Material, unreal.MaterialFactoryNew())
    if translucent:
        mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
        mat.set_editor_property("two_sided", True)
    if unlit:
        mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT)
    for flag in ("used_with_instanced_static_meshes",):
        try:
            mat.set_editor_property(flag, True)
        except Exception as exc:  # noqa: BLE001
            unreal.log_warning("could not set %s: %s" % (flag, exc))

    color = mel.create_material_expression(mat, unreal.MaterialExpressionVectorParameter, -500, 0)
    color.set_editor_property("parameter_name", "Color")
    color.set_editor_property("default_value", unreal.LinearColor(0.7, 0.7, 0.7, 1.0))

    if unlit:
        mel.connect_material_property(color, "", MP.MP_EMISSIVE_COLOR)
    else:
        mel.connect_material_property(color, "", MP.MP_BASE_COLOR)
        rough = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -500, 250)
        rough.set_editor_property("r", 0.85)
        mel.connect_material_property(rough, "", MP.MP_ROUGHNESS)

    if translucent:
        opacity = mel.create_material_expression(mat, unreal.MaterialExpressionScalarParameter, -500, 400)
        opacity.set_editor_property("parameter_name", "Opacity")
        opacity.set_editor_property("default_value", 0.35)
        mel.connect_material_property(opacity, "", MP.MP_OPACITY)

    mel.recompile_material(mat)
    eal.save_asset(path, only_if_is_dirty=False)
    unreal.log("BASSETUP created " + path)


def make_map():
    path = "/Game/Maps/Arena"
    if eal.does_asset_exist(path):
        unreal.log("BASSETUP map exists " + path)
        return
    world = tools.create_asset("Arena", "/Game/Maps", unreal.World, unreal.WorldFactory())
    eal.save_asset(path, only_if_is_dirty=False)
    unreal.log("BASSETUP created " + path + " -> " + str(world))


make_material("M_Solid")
make_material("M_Unlit", unlit=True)
make_material("M_Preview", unlit=True, translucent=True)
make_map()
unreal.log("BASSETUP done")
