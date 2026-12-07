import bpy, sys, json

# Inspeciona GLBs de armas: UVs, vertex colors, materiais, poligonos
files = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    print("===", f)
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        me = ob.data
        uv = me.uv_layers.active is not None
        vc = (
            me.color_attributes.active is not None
            if hasattr(me, "color_attributes")
            else False
        )
        print(
            f"  obj={ob.name!r} verts={len(me.vertices)} polys={len(me.polygons)} uv={uv} vcol={vc}"
        )
        for slot in ob.material_slots:
            m = slot.material
            if not m:
                continue
            use_nodes = m.use_nodes
            texs = []
            if use_nodes and m.node_tree:
                for n in m.node_tree.nodes:
                    if n.type == "TEX_IMAGE" and n.image:
                        texs.append((n.image.name, tuple(n.image.size)))
            print(
                f"    mat={m.name!r} base={tuple(round(c, 3) for c in m.diffuse_color)} rough={getattr(m, 'roughness', None)} tex={texs}"
            )
