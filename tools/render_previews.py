import bpy, sys, os, math
from mathutils import Vector

# Renderiza previews dos GLBs: (1) vista 3/4 em perspectiva com a transform do
# viewmodel aplicada (apenas R_y(pi/2), como em weapons.js L183) e (2) perfil
# ortografico lateral. Tambem imprime bbox para comparacao de eixos.
# Uso: blender --background --python tools/render_previews.py -- <old_dir> <new_dir> <out_dir>

args = sys.argv[sys.argv.index("--") + 1 :]
old_dir, new_dir, out_dir = args[0], args[1], args[2]
os.makedirs(out_dir, exist_ok=True)

WEAPONS = ["pistol", "smg", "rifle", "shotgun", "sniper", "launcher"]


def bbox_of(ob):
    vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    mn = Vector((9e9,) * 3)
    mx = Vector((-9e9,) * 3)
    for v in vs:
        for k in range(3):
            mn[k] = min(mn[k], v[k])
            mx[k] = max(mx[k], v[k])
    return mn, mx


def render_one(path, out_pov, out_side):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        print("EMPTY", path)
        return
    # NAO aplicar rotacao aqui: o GLB e Y-up e o import do Blender ja devolve a
    # cena em Z-up (em pe, como construida). A transform R_y(pi/2) de weapons.js
    # so existe no espaco Y-up do three.js; replica-la em Blender Z-up rolaria o
    # modelo 90 graus.
    # centraliza no mundo (so para enquadramento; a orientacao e preservada)
    mn = Vector((9e9,) * 3)
    mx = Vector((-9e9,) * 3)
    for ob in meshes:
        a, b = bbox_of(ob)
        mn = Vector((min(mn[k], a[k]) for k in range(3)))
        mx = Vector((max(mx[k], b[k]) for k in range(3)))
    ctr = (mn + mx) / 2
    size = mx - mn
    print(
        "BBOX",
        os.path.basename(path),
        "min",
        [round(v, 3) for v in mn],
        "max",
        [round(v, 3) for v in mx],
    )
    for ob in meshes:
        ob.location -= ctr

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_cavity = True
    scene.render.resolution_x = 640
    scene.render.resolution_y = 480
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"

    # camera 1: vista 3/4 em perspectiva (lado/topa/traseira), mostra silhueta
    # e profundidade da arma
    cam1 = bpy.data.cameras.new("pov")
    cam1.lens = 45
    cam1_ob = bpy.data.objects.new("pov", cam1)
    scene.collection.objects.link(cam1_ob)
    cam1_ob.location = (max(size) * 1.15, max(size) * 0.55, max(size) * 0.70)
    d = Vector((0, 0, 0)) - Vector(cam1_ob.location)
    cam1_ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam1_ob
    scene.render.filepath = out_pov
    bpy.ops.render.render(write_still=True)

    # camera 2: perfil lateral ortografico olhando ao longo do eixo de espessura
    # (o mais fino), com altura vertical na tela
    ext = (size.x, size.y, size.z)
    thin = ext.index(min(ext))
    d2 = Vector((0.0, 0.0, 0.0))
    d2[thin] = 1.0
    cam2 = bpy.data.cameras.new("side")
    cam2.type = "ORTHO"
    cam2.ortho_scale = max(size) * 1.15
    cam2_ob = bpy.data.objects.new("side", cam2)
    scene.collection.objects.link(cam2_ob)
    cam2_ob.location = d2 * max(size) * 2
    cam2_ob.rotation_euler = (-d2).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam2_ob
    scene.render.filepath = out_side
    bpy.ops.render.render(write_still=True)
    print("RENDER", out_pov, out_side)


for tag, d in (("old", old_dir), ("new", new_dir)):
    for w in WEAPONS:
        p = os.path.join(d, "weapon_%s.glb" % w)
        if os.path.exists(p):
            render_one(
                p,
                os.path.join(out_dir, "%s_%s_pov.png" % (tag, w)),
                os.path.join(out_dir, "%s_%s_side.png" % (tag, w)),
            )
        else:
            print("MISSING", p)
print("DONE")
