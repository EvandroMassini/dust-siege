import bpy, sys, os

# Pipeline de armas (lowpoly estilizado):
#   join das pecas -> bevel em arestas duras (realce de aresta sob luz direta) -> export GLB
# Materiais/nomes sao preservados por round-trip (o jogo nao depende de nomes de pecas de arma).

args = sys.argv[sys.argv.index("--") + 1 :]
src_dir, dst_dir = args[0], args[1]
names = args[2:]

os.makedirs(dst_dir, exist_ok=True)
for name in names:
    src = os.path.join(src_dir, name + ".glb")
    dst = os.path.join(dst_dir, name + ".glb")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    meshes = [o for o in bpy.context.view_layer.objects if o.type == "MESH"]
    bpy.context.view_layer.objects.active = meshes[0]
    for o in bpy.context.view_layer.objects:
        o.select_set(o in meshes)
    if len(meshes) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    mod = ob.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = 0.004
    mod.segments = 1
    mod.limit_method = "ANGLE"
    mod.angle_limit = 0.785398  # 45 graus
    mod.use_clamp_overlap = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    # normais flat preservadas (facetas lowpoly); sem smooth automático
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(
        filepath=dst, export_format="GLB", export_apply=True, export_yup=True
    )
    print("OK", name, "polys=", len(ob.data.polygons))
