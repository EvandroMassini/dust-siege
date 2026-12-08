import bpy, sys, os, math

# Reconstrucao das armas do jogador (primeira pessoa), estilo lowpoly estilizado.
# Convencao de autoracao (Blender Z-up): X = comprimento (boca em +X),
# Z = cima (mira em +Z, punho em -Z), Y = espessura lateral.
# Cada peca: box com chanfro (bevel modifier) ou cilindro de N faces com smooth
# por angulo; materiais PBR simples (gunmetal/preto/tan/oliva/acento).
# Uso: blender --background --python tools/build_guns_v2.py -- <out_dir>

args = sys.argv[sys.argv.index("--") + 1 :]
out_dir = args[0]
os.makedirs(out_dir, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, color, rough=0.6, metal=0.1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m


M = {
    "gun": mat("gunmetal", (0.150, 0.160, 0.185), 0.55, 0.35),
    "blk": mat("black", (0.045, 0.045, 0.055), 0.65, 0.2),
    "tan": mat("tan", (0.430, 0.300, 0.165), 0.7, 0.0),
    "oliva": mat("olive", (0.230, 0.260, 0.185), 0.65, 0.05),
    "steel": mat("steel", (0.330, 0.350, 0.385), 0.45, 0.55),
    "acc": mat("accent", (0.750, 0.330, 0.080), 0.5, 0.1),
    "lens": mat("lens", (0.100, 0.220, 0.380), 0.25, 0.6),
}

parts = []  # (obj, mat)


def box(name, sx, sy, sz, loc, m, bevel=0.004, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = ob.modifiers.new("Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 1
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(45)
        mod.use_clamp_overlap = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    ob.data.materials.append(m)
    parts.append(ob)
    return ob


def cyl(name, r, length, loc, m, axis="X", faces=8, smooth=True, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=faces, radius=r, depth=length, location=loc, rotation=rot
    )
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    if axis == "X":
        ob.rotation_euler = (0, math.radians(90), 0)
    elif axis == "Y":
        ob.rotation_euler = (math.radians(90), 0, 0)
    bpy.ops.object.transform_apply(rotation=True)
    if smooth:
        bpy.ops.object.shade_smooth_by_angle(
            angle=math.radians(50), keep_sharp_edges=True
        )
    ob.data.materials.append(m)
    parts.append(ob)
    return ob


def build_gun(name):
    global parts
    parts = []
    return None


def finish(name, slim=(0.80, 0.86)):
    global parts
    bpy.ops.object.select_all(action="DESELECT")
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    # afina a secao transversal (Y lateral, Z vertical) mantendo o comprimento (X):
    # a normalizacao do viewmodel fixa a maior dimensao em 0.62, entao e a
    # proporcao comprimento/espessura que controla o enquadramento na tela
    ob.scale = (1.0, slim[0], slim[1])
    bpy.ops.object.transform_apply(scale=True)
    path = os.path.join(out_dir, name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", export_apply=True, export_yup=True
    )
    print("OK", name, "polys=", len(ob.data.polygons))
    parts = []


# ── PISTOL: slide chanfrado, frame, punho inclinado, guarda, mira, cano ──
build_gun("pistol")
box("slide", 0.170, 0.030, 0.042, (0.0, 0, 0.030), M["gun"])
box("frame", 0.140, 0.028, 0.026, (-0.010, 0, 0.000), M["blk"])
box(
    "grip",
    0.036,
    0.026,
    0.110,
    (-0.075, 0, -0.055),
    M["tan"],
    rot=(0, math.radians(-14), 0),
)
box("guard_a", 0.010, 0.010, 0.030, (-0.030, 0, -0.020), M["blk"])
box("guard_b", 0.045, 0.010, 0.008, (-0.012, 0, -0.032), M["blk"])
box("rail", 0.120, 0.012, 0.008, (-0.010, 0, 0.054), M["steel"])
box("rearsight", 0.012, 0.020, 0.012, (-0.070, 0, 0.058), M["blk"])
box("frontsight", 0.008, 0.010, 0.014, (0.075, 0, 0.058), M["acc"])
cyl("barrel", 0.009, 0.060, (0.105, 0, 0.030), M["steel"])
cyl(
    "magbase",
    0.020,
    0.012,
    (-0.088, 0, -0.108),
    M["steel"],
    axis="Z",
    faces=8,
    rot=(0, math.radians(-14), 0),
)
finish("weapon_pistol")

# ── SMG: receiver chanfrado, supressor, magazine inclinado, coronha haste ──
build_gun("smg")
box("receiver", 0.230, 0.042, 0.062, (-0.020, 0, 0.010), M["gun"])
box("railtop", 0.160, 0.014, 0.010, (-0.020, 0, 0.046), M["blk"])
box("forend", 0.090, 0.038, 0.040, (0.090, 0, 0.000), M["oliva"])
cyl("barrel", 0.010, 0.100, (0.160, 0, 0.014), M["blk"])
cyl("suppressor", 0.017, 0.100, (0.250, 0, 0.014), M["blk"], faces=10)
box(
    "mag",
    0.030,
    0.028,
    0.130,
    (-0.055, 0, -0.070),
    M["blk"],
    rot=(0, math.radians(-12), 0),
)
box(
    "grip",
    0.030,
    0.024,
    0.095,
    (-0.115, 0, -0.055),
    M["tan"],
    rot=(0, math.radians(-16), 0),
)
box("stock_a", 0.090, 0.016, 0.016, (-0.180, 0, 0.020), M["steel"])
box("stock_b", 0.030, 0.024, 0.055, (-0.225, 0, 0.010), M["oliva"])
box("rearsight", 0.012, 0.022, 0.014, (-0.100, 0, 0.058), M["blk"])
box("frontsight", 0.008, 0.012, 0.016, (0.120, 0, 0.056), M["acc"])
finish("weapon_smg")

# ── RIFLE: receiver longo, cano fino, freante de boca, magazine, coronha ──
build_gun("rifle")
box("receiver", 0.300, 0.044, 0.064, (-0.030, 0, 0.010), M["gun"])
box("handguard", 0.160, 0.040, 0.046, (0.130, 0, 0.006), M["oliva"])
cyl("barrel", 0.010, 0.220, (0.280, 0, 0.014), M["blk"])
cyl("brake", 0.015, 0.045, (0.400, 0, 0.014), M["steel"], faces=8)
box(
    "mag",
    0.045,
    0.030,
    0.140,
    (-0.040, 0, -0.080),
    M["gun"],
    rot=(0, math.radians(-18), 0),
)
box(
    "grip",
    0.030,
    0.024,
    0.095,
    (-0.130, 0, -0.055),
    M["tan"],
    rot=(0, math.radians(-16), 0),
)
box("stock", 0.110, 0.030, 0.070, (-0.230, 0, -0.005), M["oliva"])
box("comb", 0.080, 0.024, 0.024, (-0.230, 0, 0.036), M["tan"])
box("railtop", 0.140, 0.014, 0.010, (-0.030, 0, 0.048), M["blk"])
box("rearsight", 0.012, 0.022, 0.014, (-0.090, 0, 0.060), M["blk"])
box("frontsight", 0.010, 0.012, 0.018, (0.190, 0, 0.056), M["acc"])
finish("weapon_rifle")

# ── SHOTGUN: receiver curto, cano + tubo de magazine, bomba, coronha ──
build_gun("shotgun")
box("receiver", 0.240, 0.046, 0.066, (-0.040, 0, 0.010), M["gun"])
cyl("barrel", 0.012, 0.300, (0.180, 0, 0.024), M["blk"])
cyl("tube", 0.010, 0.260, (0.160, 0, -0.006), M["steel"])
box("pump", 0.070, 0.044, 0.044, (0.110, 0, -0.006), M["tan"])
cyl("choke", 0.014, 0.030, (0.335, 0, 0.024), M["steel"], faces=8)
box(
    "mag",
    0.040,
    0.030,
    0.100,
    (-0.060, 0, -0.070),
    M["blk"],
    rot=(0, math.radians(-10), 0),
)
box("gripstock", 0.130, 0.032, 0.062, (-0.210, 0, -0.010), M["tan"])
box("railtop", 0.120, 0.014, 0.010, (-0.040, 0, 0.048), M["blk"])
box("rearsight", 0.012, 0.022, 0.014, (-0.090, 0, 0.060), M["blk"])
box("bead", 0.008, 0.008, 0.010, (0.320, 0, 0.040), M["acc"])
finish("weapon_shotgun")

# ── SNIPER: receiver longo, cano fino longo, luneta com aneis e lente ──
build_gun("sniper")
box("receiver", 0.340, 0.044, 0.060, (-0.060, 0, 0.006), M["gun"])
cyl("barrel", 0.009, 0.400, (0.280, 0, 0.010), M["blk"])
cyl("brake", 0.014, 0.050, (0.490, 0, 0.010), M["steel"], faces=8)
cyl("scope", 0.018, 0.170, (-0.020, 0, 0.070), M["blk"], faces=10)
cyl("scopering_a", 0.021, 0.014, (-0.080, 0, 0.070), M["steel"], faces=10)
cyl("scopering_b", 0.021, 0.014, (0.040, 0, 0.070), M["steel"], faces=10)
cyl("lens", 0.015, 0.006, (0.068, 0, 0.070), M["lens"], faces=10)
box("mount_a", 0.020, 0.016, 0.030, (-0.080, 0, 0.044), M["blk"])
box("mount_b", 0.020, 0.016, 0.030, (0.040, 0, 0.044), M["blk"])
box("mag", 0.050, 0.030, 0.090, (-0.060, 0, -0.060), M["gun"])
box(
    "grip",
    0.030,
    0.024,
    0.095,
    (-0.160, 0, -0.055),
    M["tan"],
    rot=(0, math.radians(-16), 0),
)
box("stock", 0.140, 0.030, 0.075, (-0.280, 0, -0.010), M["oliva"])
box("cheek", 0.090, 0.024, 0.026, (-0.280, 0, 0.036), M["tan"])
box(
    "bipod_a",
    0.012,
    0.012,
    0.060,
    (0.140, 0, -0.030),
    M["blk"],
    rot=(math.radians(20), 0, 0),
)
box(
    "bipod_b",
    0.012,
    0.012,
    0.060,
    (0.140, 0, -0.030),
    M["blk"],
    rot=(math.radians(-20), 0, 0),
)
finish("weapon_sniper")

# ── LAUNCHER: tubo principal 10 faces, trombeta traseira, aros, punho ──
build_gun("launcher")
cyl("tube", 0.036, 0.420, (-0.020, 0, 0.010), M["oliva"], faces=10)
bpy.ops.mesh.primitive_cone_add(
    vertices=10,
    radius1=0.055,
    radius2=0.036,
    depth=0.090,
    location=(-0.270, 0, 0.010),
    rotation=(0, math.radians(-90), 0),
)
ob = bpy.context.view_layer.objects.active
ob.name = "bell"
bpy.ops.object.transform_apply(rotation=True)
bpy.ops.object.shade_smooth_by_angle(angle=math.radians(50), keep_sharp_edges=True)
ob.data.materials.append(M["blk"])
parts.append(ob)
cyl("ring_a", 0.040, 0.016, (0.100, 0, 0.010), M["blk"], faces=10)
cyl("ring_b", 0.040, 0.016, (-0.100, 0, 0.010), M["blk"], faces=10)
cyl("frontring", 0.042, 0.020, (0.190, 0, 0.010), M["steel"], faces=10)
box(
    "grip",
    0.030,
    0.024,
    0.095,
    (-0.060, 0, -0.060),
    M["tan"],
    rot=(0, math.radians(-16), 0),
)
box("triggerblock", 0.060, 0.030, 0.030, (-0.020, 0, -0.026), M["gun"])
box("sight_a", 0.012, 0.012, 0.030, (0.060, 0, 0.052), M["blk"])
box("sight_b", 0.012, 0.012, 0.030, (-0.140, 0, 0.052), M["blk"])
box("warhead", 0.070, 0.030, 0.030, (0.230, 0, 0.010), M["acc"])
finish("weapon_launcher")

print("DONE")
