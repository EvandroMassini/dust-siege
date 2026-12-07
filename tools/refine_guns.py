import bpy, sys, os, math

# Refino visual das armas (lowpoly estilizado, sem texturas):
#   join das pecas -> bevel (realce de aresta) -> smooth por angulo (cilindros
#   arredondados, arestas de caixa permanecem facetas) -> export GLB.
# Unidades: as armas vivem em metros no GLB; width do bevel em metros tambem.
# Uso: blender --background --python tools/refine_guns.py -- <dir> <width> <smooth_deg> <names...>

args = sys.argv[sys.argv.index("--") + 1 :]
gun_dir = args[0]
width = float(args[1])
smooth_deg = float(args[2])
names = args[3:]

for name in names:
    path = os.path.join(gun_dir, name + ".glb")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.view_layer.objects if o.type == "MESH"]
    bpy.context.view_layer.objects.active = meshes[0]
    for o in bpy.context.view_layer.objects:
        o.select_set(o in meshes)
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active

    mod = ob.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = 1
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(45)
    mod.use_clamp_overlap = True
    bpy.ops.object.modifier_apply(modifier=mod.name)

    # smooth por angulo: faces de cilindros suavizam, caixas mantem facetas
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.shade_smooth_by_angle(
        angle=math.radians(smooth_deg), keep_sharp_edges=True
    )

    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", export_apply=True, export_yup=True
    )
    print("OK", name, "polys=", len(ob.data.polygons))
