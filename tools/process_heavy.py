import bpy, sys, os, re
from mathutils import Vector, Matrix

# Deriva assets/soldiers/heavy.glb a partir de figure.glb:
# placas de armadura low-poly ( ombros, peitoral, mochila, capacete, coxas )
# skinned aos mesmos ossos Mixamo => clips/retarget do jogo continuam valendo.
# Nomes das placas com prefixo 'Armor' (sem chave de tint em ai.js => cor autorada).

src, dst = sys.argv[sys.argv.index("--") + 1 :]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
if arm is None:
    sys.exit("sem armature")
bones = {b.name: b for b in arm.data.bones}
MW = arm.matrix_world


# osso Mixamo no figure.glb vem como 'mixamorig:LeftShoulder_07' (com ':' e sufixo);
# normaliza para a forma limpa 'mixamorigLeftShoulder' (mesma convencao do retarget.js)
def _clean(n):
    return re.sub(r"_\d+$", "", n.replace(":", ""))


bones_clean = {}
for b in arm.data.bones:
    bones_clean.setdefault(_clean(b.name), b)

# altura total da figura em unidades (cm-like) para escalar placas
zmin = zmax = None
for ob in bpy.data.objects:
    if ob.type == "MESH":
        for c in ob.bound_box:
            w = MW @ Vector(c)
            zmin = w.z if zmin is None else min(zmin, w.z)
            zmax = w.z if zmax is None else max(zmax, w.z)
H = zmax - zmin
u = H / 175.0
print("altura=", round(H, 2), "u=", round(u, 4))

# eixo frontal da figura: centro da mesh Eyes vs osso head
eyes = next(
    (
        o
        for o in bpy.data.objects
        if o.type == "MESH"
        and (o.name.startswith("Eyes") or o.data.name.startswith("Eyes"))
    ),
    None,
)
head_b = bones_clean.get("mixamorigHead")
fwd = Vector((0, -1, 0))
if eyes and head_b:
    ec = sum((MW @ Vector(c) for c in eyes.bound_box), Vector()) / 8.0
    d = ec - (MW @ head_b.head_local)
    fwd = (
        Vector((0, -1 if d.y < 0 else 1, 0))
        if abs(d.y) >= abs(d.x)
        else Vector((-1 if d.x < 0 else 1, 0, 0))
    )
print("forward=", tuple(round(v, 2) for v in fwd))


def bone_pos(name):
    b = bones_clean.get(name)
    return (MW @ b.head_local) if b else None


def bone_of(name):
    b = bones_clean.get(name)
    return b.name if b else None


def plate(name, center_world, size, bone):
    # cube criado na origem; os vertices vao para o espaco LOCAL da armature
    # (mesma convencao dos skinned meshes importados: objeto com a mesma
    # transform da armature => espaco local == espaco da armature)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (size[0] * u, size[1] * u, size[2] * u)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = ob.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = 1.2 * u
    mod.segments = 1
    mod.limit_method = "ANGLE"
    bpy.ops.object.modifier_apply(modifier=mod.name)
    # translada os vertices para a posicao local (espaco da armature) do centro
    local_center = MW.inverted() @ center_world
    for v in ob.data.vertices:
        v.co += local_center
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")
    am = ob.modifiers.new(name="Armature", type="ARMATURE")
    am.object = arm
    ob.parent = arm
    ob.matrix_parent_inverse = Matrix.Identity(4)
    mat = bpy.data.materials.get("ArmorMat") or bpy.data.materials.new("ArmorMat")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.13, 0.15, 0.19, 1)
        bsdf.inputs["Metallic"].default_value = 0.35
        bsdf.inputs["Roughness"].default_value = 0.5
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    return ob


plates = []
# nomes de osso Mixamo no figure.glb: 'mixamorig:LeftShoulder_07' -> busca pela forma limpa
for side, sx in (("Left", 1), ("Right", -1)):
    sh = bone_pos(f"mixamorig{side}Shoulder") or bone_pos(f"mixamorig{side}Arm")
    if sh:
        # direcao "para fora" do corpo a partir da posicao real do osso
        outward = 1 if sh.x >= 0 else -1
        c = sh + Vector((outward * 5 * u, 0, 4 * u))
        plates.append(
            plate(
                f"Armor_pauldron_{side}",
                c,
                (15, 13, 11),
                bone_of(f"mixamorig{side}Shoulder") or bone_of(f"mixamorig{side}Arm"),
            )
        )
    ul = bone_pos(f"mixamorig{side}UpLeg")
    if ul:
        outward = 1 if ul.x >= 0 else -1
        plates.append(
            plate(
                f"Armor_thigh_{side}",
                ul + Vector((outward * 2 * u, 0, 0)),
                (19, 21, 20),
                bone_of(f"mixamorig{side}UpLeg"),
            )
        )

sp2 = bone_pos("mixamorigSpine2") or bone_pos("mixamorigSpine1")
neck = bone_pos("mixamorigNeck")
if sp2 and neck:
    chest = (sp2 + neck) / 2 + fwd * 5 * u
    plates.append(
        plate(
            "Armor_chest",
            chest,
            (31, 17, 25),
            bone_of("mixamorigSpine2") or bone_of("mixamorigSpine1"),
        )
    )
    sp1 = bone_pos("mixamorigSpine1") or sp2
    plates.append(
        plate(
            "Armor_pack",
            (sp2 + neck) / 2 - fwd * 11 * u,
            (23, 10, 26),
            bone_of("mixamorigSpine1") or bone_of("mixamorigSpine2"),
        )
    )
if head_b:
    hp = MW @ head_b.head_local
    plates.append(
        plate("Armor_helmet", hp + Vector((0, 0, 9 * u)), (25, 27, 20), head_b.name)
    )

print("placas:", [p.name for p in plates])
missing = sorted({vg.name for p in plates for vg in p.vertex_groups})
print("grupos:", missing)

# join das placas em um unico mesh
bpy.ops.object.select_all(action="DESELECT")
for p in plates:
    p.select_set(True)
bpy.context.view_layer.objects.active = plates[0]
bpy.ops.object.join()
joined = bpy.context.view_layer.objects.active
# o nome que o GLTFLoader usa como o.name vem do meshDef.name (dados da malha), nao do objeto
joined.name = "Armor_PackedMaterial1mat_0"
joined.data.name = "Armor_PackedMaterial1mat_0"

bpy.ops.object.select_all(action="DESELECT")
joined.select_set(True)
bpy.context.view_layer.objects.active = joined
bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", export_yup=True)
print("OK export", dst)
