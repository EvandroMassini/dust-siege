import bpy, sys
from mathutils import Vector

src = sys.argv[sys.argv.index("--") + 1]
dst = sys.argv[sys.argv.index("--") + 2]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# escala do objeto armature e das mesh
for ob in bpy.data.objects:
    if ob.type == "ARMATURE":
        print(
            "ARMATURE",
            ob.name,
            "scale=",
            tuple(round(v, 5) for v in ob.scale),
            "matrix_world.diagnostics=",
            tuple(round(ob.matrix_world.to_scale()[i], 5) for i in range(3)),
        )
        hs = [b.head_local for b in ob.data.bones]
        ys = [h.y for h in hs]
        print(
            "  bones head_local y range:",
            round(min(ys), 2),
            round(max(ys), 2),
            "n=",
            len(hs),
        )
    elif ob.type == "MESH":
        # bbox em world
        ws = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        zs = [w.z for w in ws]
        ys = [w.y for w in ws]
        print(
            "MESH",
            ob.name,
            "obj.scale=",
            tuple(round(v, 5) for v in ob.scale),
            "world Y range=",
            round(min(ys), 3),
            round(max(ys), 3),
            "verts=",
            len(ob.data.vertices),
        )

# bbox total em world (eixo Z = up no Blender glTF import)
zmin = zmax = None
for ob in bpy.data.objects:
    if ob.type == "MESH":
        for c in ob.bound_box:
            w = ob.matrix_world @ Vector(c)
            zmin = w.z if zmin is None else min(zmin, w.z)
            zmax = w.z if zmax is None else max(zmax, w.z)
print("TOTAL world Z height =", round(zmax - zmin, 4))

bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_yup=True)
print("OK export", dst)
