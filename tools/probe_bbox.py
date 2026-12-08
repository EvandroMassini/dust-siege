import bpy, sys, os, mathutils

# Probe: carrega cada GLB e imprime min/max do bbox (coordenadas do arquivo glTF,
# sem transform de jogo) para comparar convensoes de eixos entre os sets.
sets = sys.argv[sys.argv.index("--") + 1 :]
for d in sets:
    for f in sorted(os.listdir(d)):
        if not f.endswith(".glb"):
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=os.path.join(d, f))
        xs, ys, zs = [], [], []
        for ob in bpy.context.scene.objects:
            if ob.type != "MESH":
                continue
            for c in ob.bound_box:
                w = ob.matrix_world @ mathutils.Vector(c)
                xs.append(w.x)
                ys.append(w.y)
                zs.append(w.z)
        print(
            "BBOX",
            os.path.basename(d),
            f,
            "X[%.3f,%.3f]=%.3f" % (min(xs), max(xs), max(xs) - min(xs)),
            "Y[%.3f,%.3f]=%.3f" % (min(ys), max(ys), max(ys) - min(ys)),
            "Z[%.3f,%.3f]=%.3f" % (min(zs), max(zs), max(zs) - min(zs)),
        )
print("DONE")
