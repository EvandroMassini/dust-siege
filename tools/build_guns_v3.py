import bpy, sys, os, math

# Reconstrucao v3 das armas do jogador (primeira pessoa), estilo lowpoly estilizado.
# Convencao de autoracao (Blender Z-up): X = comprimento (boca em +X),
# Y = espessura lateral, Z = cima (mira em +Z, punho em -Z).
# Export com export_yup=True -> glTF Y-up padrao (Y = cima); o viewmodel em
# weapons.js aplica apenas R_y(pi/2), entao o arquivo padrao aparece em pe.
# v3: silhuetas distintas por arma, menos caixudo (chanfro 2 segmentos,
# pecas afuniladas/inclinadas, tubos facetados) e paletas por arma.
# Uso: blender --background --python tools/build_guns_v3.py -- <out_dir>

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


parts = []  # objetos da arma atual


def box(name, sx, sy, sz, loc, m, bevel=0.004, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        mod = ob.modifiers.new("Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(45)
        mod.use_clamp_overlap = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    ob.data.materials.append(m)
    parts.append(ob)
    return ob


def taperbox(name, sx, sy, sz, loc, m, taper=0.8, rot=(0, 0, 0), bevel=0.004):
    # caixa com a face de cima (+Z) reduzida por `taper` em X/Y:
    # aparece facetada/em cunha, quebrando a aparencia de caixa pura
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True)
    if taper != 1.0:
        for v in ob.data.vertices:
            if v.co.z > 0:
                v.co.x *= taper
                v.co.y *= taper
    if bevel:
        mod = ob.modifiers.new("Bevel", type="BEVEL")
        mod.width = bevel
        mod.segments = 2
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


def cone(name, r1, r2, length, loc, m, axis="X", faces=8, smooth=True):
    # conealongo: r1 na extremidade -eixo, r2 na +eixo (antes da rotacao).
    # axis="X" com rot (0, 90deg): r1 fica em -X, r2 em +X (boca).
    bpy.ops.mesh.primitive_cone_add(
        vertices=faces, radius1=r1, radius2=r2, depth=length, location=loc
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


def curved_mag(name, n, seg_lens, w, d, top, a0, step, m):
    # carregador curvo: n caixas encadeadas, cada uma girada em torno de Y
    # (angulos negativos curvam a base para a frente, estilo AK/MP5).
    # top = (x, z) do centro do topo do primeiro segmento.
    tx, tz = top
    for i in range(n):
        a = a0 + step * i
        L = seg_lens[i] if isinstance(seg_lens, (list, tuple)) else seg_lens
        cx = tx - math.sin(a) * L / 2.0
        cz = tz - math.cos(a) * L / 2.0
        box("%s_s%d" % (name, i), w, d, L, (cx, 0, cz), m, rot=(0, a, 0))
        tx -= math.sin(a) * L
        tz -= math.cos(a) * L


def build_gun(name):
    global parts
    parts = []


def finish(name, slim=(0.85, 0.90)):
    global parts
    bpy.ops.object.select_all(action="DESELECT")
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    # afina a secao transversal (Y lateral, Z vertical) mantendo o comprimento:
    # a normalizacao do viewmodel fixa a maior dimensao em 0.62, entao e a
    # proporcao comprimento/espessura que controla o enquadramento na tela
    ob.scale = (1.0, slim[0], slim[1])
    bpy.ops.object.transform_apply(scale=True)
    # isola a arma no cena: remove qualquer outra malha antes de exportar,
    # para cada GLB conter exatamente uma arma
    for other in list(bpy.data.objects):
        if other.type == "MESH" and other is not ob:
            bpy.data.objects.remove(other, do_unlink=True)
    path = os.path.join(out_dir, name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", export_apply=True, export_yup=True
    )
    print("OK", name, "polys=", len(ob.data.polygons))
    parts = []


# ── PISTOL: L compacta, cano expondo alem do slide, duas tonas (preto/FDE) ──
build_gun("pistol")
P = {
    "slide": mat("p_slide", (0.055, 0.055, 0.070), 0.5, 0.3),
    "frame": mat("p_frame", (0.50, 0.38, 0.22), 0.65, 0.0),
    "steel": mat("p_steel", (0.44, 0.46, 0.50), 0.4, 0.6),
    "acc": mat("p_acc", (0.85, 0.42, 0.08), 0.5, 0.1),
    "mag": mat("p_mag", (0.10, 0.10, 0.115), 0.6, 0.25),
}
taperbox("slide", 0.160, 0.030, 0.040, (0.005, 0, 0.034), P["slide"], taper=0.80)
taperbox("frame", 0.130, 0.028, 0.024, (-0.012, 0, 0.004), P["frame"], taper=0.88)
box(
    "grip",
    0.034,
    0.026,
    0.100,
    (-0.070, 0, -0.050),
    P["frame"],
    rot=(0, math.radians(-14), 0),
)
box(
    "magbase",
    0.030,
    0.022,
    0.010,
    (-0.083, 0, -0.102),
    P["mag"],
    rot=(0, math.radians(-14), 0),
)
box("guard_a", 0.007, 0.008, 0.028, (-0.026, 0, -0.016), P["slide"])
box("guard_b", 0.036, 0.008, 0.007, (-0.010, 0, -0.029), P["slide"])
cyl("barrel", 0.0085, 0.058, (0.108, 0, 0.034), P["steel"], faces=8)
box("rearsight", 0.010, 0.018, 0.010, (-0.066, 0, 0.058), P["slide"])
box("frontsight", 0.006, 0.007, 0.012, (0.074, 0, 0.058), P["acc"])
finish("weapon_pistol", slim=(0.82, 0.92))

# ── SMG: receiver oliva facetado, supressor tubo, magazine curvo, coronha esqueleto ──
build_gun("smg")
S = {
    "olive": mat("s_olive", (0.17, 0.20, 0.13), 0.62, 0.05),
    "blk": mat("s_blk", (0.05, 0.05, 0.06), 0.6, 0.2),
    "steel": mat("s_steel", (0.40, 0.42, 0.46), 0.45, 0.55),
    "acc": mat("s_acc", (0.75, 0.12, 0.10), 0.5, 0.1),
}
taperbox("receiver", 0.205, 0.042, 0.056, (-0.030, 0, 0.014), S["olive"], taper=0.84)
box("railtop", 0.130, 0.012, 0.008, (-0.030, 0, 0.046), S["blk"])
taperbox("forend", 0.065, 0.036, 0.034, (0.072, 0, 0.006), S["blk"], taper=0.78)
cyl("barrel", 0.009, 0.050, (0.125, 0, 0.020), S["blk"])
cyl("suppressor", 0.0165, 0.130, (0.205, 0, 0.020), S["blk"], faces=10)
cyl("sup_ring", 0.018, 0.012, (0.262, 0, 0.020), S["steel"], faces=10)
curved_mag(
    "mag",
    3,
    [0.055, 0.055, 0.048],
    0.030,
    0.026,
    (-0.050, -0.018),
    math.radians(-8),
    math.radians(-9),
    S["blk"],
)
box(
    "grip",
    0.030,
    0.024,
    0.092,
    (-0.112, 0, -0.052),
    S["blk"],
    rot=(0, math.radians(-16), 0),
)
box("stock_rod", 0.090, 0.010, 0.010, (-0.172, 0, 0.026), S["steel"])
box("butt", 0.012, 0.028, 0.058, (-0.222, 0, 0.012), S["blk"])
box("rearsight", 0.010, 0.018, 0.014, (-0.096, 0, 0.056), S["acc"])
box("frontsight", 0.007, 0.008, 0.014, (0.100, 0, 0.052), S["blk"])
finish("weapon_smg", slim=(0.85, 0.90))

# ── RIFLE: receiver FDE, guard-mao cilindrico facetado oliva, magazine inclinado forte, coronha fixa ──
build_gun("rifle")
R = {
    "fde": mat("r_fde", (0.36, 0.31, 0.19), 0.62, 0.05),
    "olive": mat("r_olive", (0.24, 0.28, 0.13), 0.6, 0.05),
    "blk": mat("r_blk", (0.05, 0.05, 0.06), 0.6, 0.2),
    "steel": mat("r_steel", (0.42, 0.44, 0.48), 0.45, 0.55),
}
taperbox("receiver", 0.270, 0.044, 0.058, (-0.045, 0, 0.014), R["fde"], taper=0.86)
box("railtop", 0.150, 0.013, 0.008, (-0.045, 0, 0.047), R["blk"])
cyl("handguard", 0.024, 0.165, (0.105, 0, 0.014), R["olive"], faces=8)
cyl("barrel", 0.0085, 0.190, (0.255, 0, 0.018), R["blk"])
cone("flashhider", 0.010, 0.0135, 0.040, (0.370, 0, 0.018), R["steel"])
curved_mag(
    "mag",
    2,
    [0.085, 0.070],
    0.040,
    0.030,
    (-0.045, -0.018),
    math.radians(-16),
    math.radians(-12),
    R["blk"],
)
box(
    "grip",
    0.030,
    0.024,
    0.092,
    (-0.128, 0, -0.050),
    R["blk"],
    rot=(0, math.radians(-16), 0),
)
taperbox("stock", 0.105, 0.030, 0.062, (-0.225, 0, 0.000), R["olive"], taper=0.72)
box("cheek", 0.070, 0.022, 0.018, (-0.225, 0, 0.034), R["fde"])
box("rearsight", 0.011, 0.020, 0.013, (-0.090, 0, 0.058), R["blk"])
box("frontsight", 0.009, 0.010, 0.016, (0.170, 0, 0.052), R["blk"])
finish("weapon_rifle", slim=(0.85, 0.90))

# ── SHOTGUN: receiver preto, cano + tubo abaixo, bomba e coronha de madeira, sem magazine caixa ──
build_gun("shotgun")
H = {
    "blk": mat("h_blk", (0.045, 0.045, 0.055), 0.55, 0.25),
    "wood": mat("h_wood", (0.42, 0.185, 0.070), 0.6, 0.0),
    "steel": mat("h_steel", (0.38, 0.40, 0.44), 0.45, 0.55),
    "brass": mat("h_brass", (0.78, 0.58, 0.16), 0.4, 0.4),
}
# receiver mais baixo/fino e com taper forte: quebra a aparencia de "slab"
# lateral que dominava a silhueta no POV
taperbox("receiver", 0.200, 0.040, 0.050, (-0.055, 0, 0.014), H["blk"], taper=0.74)
cyl("barrel", 0.0115, 0.300, (0.175, 0, 0.028), H["blk"])
cyl("tube", 0.0095, 0.255, (0.150, 0, -0.004), H["steel"])
# bomba de madeira maior: volume legitimo sob o cano, legivel no POV
cyl("pump", 0.021, 0.075, (0.095, 0, -0.004), H["wood"], faces=10)
cyl("choke", 0.0135, 0.026, (0.336, 0, 0.028), H["steel"])
taperbox(
    "stock",
    0.135,
    0.030,
    0.052,
    (-0.215, 0, -0.006),
    H["wood"],
    taper=0.60,
    rot=(0, math.radians(-5), 0),
)
box("buttplate", 0.010, 0.030, 0.052, (-0.282, 0, -0.010), H["blk"])
box("bead", 0.007, 0.007, 0.009, (0.318, 0, 0.042), H["brass"])
box("rearsight", 0.012, 0.020, 0.012, (-0.075, 0, 0.052), H["blk"])
finish("weapon_shotgun", slim=(0.85, 0.90))

# ── SNIPER: chassis verde, ferrolho lateral, luneta grande, coronha esqueleto, cano longo ──
build_gun("sniper")
N = {
    "green": mat("n_green", (0.115, 0.165, 0.080), 0.6, 0.05),
    "blk": mat("n_blk", (0.05, 0.05, 0.06), 0.6, 0.2),
    "steel": mat("n_steel", (0.42, 0.44, 0.48), 0.45, 0.55),
    "lens": mat("n_lens", (0.10, 0.25, 0.45), 0.25, 0.6),
}
taperbox("chassis", 0.290, 0.042, 0.052, (-0.060, 0, 0.012), N["green"], taper=0.84)
cyl("barrel", 0.0075, 0.360, (0.290, 0, 0.014), N["blk"])
cyl("brake", 0.0145, 0.055, (0.495, 0, 0.014), N["steel"])
cyl("scope", 0.016, 0.150, (-0.030, 0, 0.074), N["blk"], faces=10)
cyl("scope_obj", 0.0205, 0.030, (0.055, 0, 0.074), N["blk"], faces=10)
cyl("scope_eye", 0.0185, 0.028, (-0.110, 0, 0.074), N["blk"], faces=10)
cyl("lens", 0.017, 0.005, (0.072, 0, 0.074), N["lens"], faces=10)
box("mount_a", 0.016, 0.014, 0.034, (-0.075, 0, 0.052), N["blk"])
box("mount_b", 0.016, 0.014, 0.034, (0.015, 0, 0.052), N["blk"])
cyl("bolt", 0.0055, 0.048, (-0.140, 0.030, 0.030), N["steel"], axis="Y")
cyl("bolt_knob", 0.0095, 0.016, (-0.140, 0.058, 0.030), N["blk"], axis="Y")
box(
    "mag",
    0.045,
    0.028,
    0.070,
    (-0.075, 0, -0.052),
    N["blk"],
    rot=(0, math.radians(-6), 0),
)
box(
    "grip",
    0.028,
    0.022,
    0.085,
    (-0.160, 0, -0.048),
    N["blk"],
    rot=(0, math.radians(-16), 0),
)
box("stock_top", 0.095, 0.009, 0.009, (-0.250, 0, 0.030), N["blk"])
box("stock_bot", 0.095, 0.009, 0.009, (-0.250, 0, -0.012), N["blk"])
box("butt", 0.012, 0.026, 0.066, (-0.305, 0, 0.008), N["blk"])
finish("weapon_sniper", slim=(0.85, 0.90))

# ── LAUNCHER: tubo oliva 10 faces, trombeta traseira, ogiva laranja saliente, aros ──
build_gun("launcher")
L = {
    "olive": mat("l_olive", (0.22, 0.26, 0.14), 0.6, 0.05),
    "blk": mat("l_blk", (0.05, 0.05, 0.06), 0.6, 0.2),
    "steel": mat("l_steel", (0.42, 0.44, 0.48), 0.45, 0.55),
    "acc": mat("l_acc", (0.82, 0.32, 0.06), 0.5, 0.1),
}
cyl("tube", 0.033, 0.380, (-0.030, 0, 0.016), L["olive"], faces=10)
cone("bell", 0.052, 0.033, 0.085, (-0.262, 0, 0.016), L["blk"], faces=10)
cyl("ring_a", 0.037, 0.014, (0.090, 0, 0.016), L["blk"], faces=10)
cyl("ring_b", 0.037, 0.014, (-0.120, 0, 0.016), L["blk"], faces=10)
cyl("front_ring", 0.039, 0.018, (0.155, 0, 0.016), L["steel"], faces=10)
cyl("warhead", 0.0255, 0.055, (0.205, 0, 0.016), L["blk"], faces=10)
cone("warhead_tip", 0.0255, 0.005, 0.075, (0.270, 0, 0.016), L["acc"], faces=10)
box(
    "grip",
    0.030,
    0.024,
    0.090,
    (-0.075, 0, -0.055),
    L["blk"],
    rot=(0, math.radians(-16), 0),
)
box("triggerblock", 0.055, 0.028, 0.028, (-0.030, 0, -0.028), L["blk"])
box("sight_a", 0.010, 0.010, 0.026, (0.055, 0, 0.056), L["blk"])
box("sight_b", 0.010, 0.010, 0.026, (-0.150, 0, 0.056), L["blk"])
finish("weapon_launcher", slim=(0.88, 0.92))

print("DONE")
