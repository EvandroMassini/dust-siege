# Gera assets/soldiers/gear.glb: roupas, armaduras e robôs dos inimigos, modelados sobre assets/soldiers/figure.glb.
#   blender --factory-startup -b --python tools/build_enemies.py -- [nomes separados por vírgula] [saida.glb]
import sys, os, math, re
import bpy
from mathutils import Vector as V, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.dont_write_bytecode = True
from enemy_kit import Kit, Body, torso, PI

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ONLY = args[0].split(",") if args and args[0] != "all" else None
OUT = args[1] if len(args) > 1 else os.path.join(ROOT, "assets", "soldiers", "gear.glb")

bpy.ops.wm.read_factory_settings(use_empty=True)
B = Body(os.path.join(ROOT, "assets", "soldiers", "figure.glb"))
P = B.pos
BLACK, RUB = 0x1b1c1e, 0x26272a
sin, cos, rad, deg = math.sin, math.cos, math.radians, math.degrees
g = lambda x, m, s: math.exp(-(((x - m) / s) ** 2))
HEAD = V((0, -0.012, 1.668))

# ───────── conjuntos reutilizáveis ─────────
def carrier(k, col, dark, pouches=3, plate=True, h=0.33):
    """colete porta-placas com cintas, fileiras de fita e porta-carregadores"""
    k.wrap((0, 0.0, 1.11), (0, 0.012, 1.235), (0, -1, 0), 0, 360, 0.012, "cloth", dark, "Spine1", keep=torso, off=0.004, nu=32, nv=4, it=6)
    if plate:
        tr = lambda y: 1 - 0.22 * max(0, y) ** 2
        k.plate((0, 0, 1.29), (0, 1, 0), 0.31, h, 0.026, "cloth", col, "Spine2", keep=torso, off=0.004, trim=tr, n=12)
        k.plate((0, 0, 1.30), (0, -1, 0), 0.31, h, 0.026, "cloth", col, "Spine2", keep=torso, off=0.004, trim=tr, n=12)
        for z in (1.215, 1.265, 1.375, 1.415):
            for d in (1, -1):
                if d == 1 and z < 1.3 and pouches:
                    continue
                k.plate((0, 0, z), (0, d, 0), 0.235, 0.02, 0.005, "cloth", dark, "Spine2", keep=torso, off=0.029, n=8, rnd=0.1)
    k.both(lambda s, _: k.strap([(s * 0.098, -0.16, 1.40), (s * 0.108, -0.10, 1.50), (s * 0.108, 0.03, 1.56), (s * 0.1, 0.15, 1.50), (s * 0.095, 0.2, 1.42)], 0.052, dark, "Spine2", off=0.008, th=0.012))
    for i in range(pouches):
        x = (i - (pouches - 1) / 2) * 0.086
        k.pouch(x, 1.185, (0.074, 0.125, 0.036), col, bone="Spine1", off=0.03)
        c, n = k.spot(x, 1.25)
        k.box(c + n * 0.045, (0.05, 0.02, 0.055), "hard", BLACK, "Spine1", bev=0.005)


def belt(k, col, buckle=BLACK, off=0.004):
    k.wrap((0, 0, 0.955), (0, 0, 1.0), (0, -1, 0), 0, 360, 0.009, "cloth", col, "Hips", src="Tops+Bottoms", keep=torso, off=off, nu=32, nv=4, it=3)
    c, n = k.spot(0, 0.98, src="Tops+Bottoms")
    k.box(c + n * (off + 0.012), (0.058, 0.016, 0.044), "metal", buckle, "Hips", bev=0.004)


def knee(k, col, dark, r=1.0):
    def one(s, side):
        k.wrap((s * 0.094, 0.02, 0.41), (s * 0.094, 0.018, 0.59), (s * 0.12, -1, 0), -62 * r, 62 * r, 0.018, "hard", col, side + "Leg", src="Bottoms", off=0.012, nu=11, nv=9, shape=lambda a, t: 0.016 * (1 - a * a) * sin(t * PI) - 0.004)
        for z in (0.435, 0.56):
            k.wrap((s * 0.094, 0.02, z - 0.011), (s * 0.094, 0.02, z + 0.011), (0, -1, 0), 0, 360, 0.004, "cloth", dark, side + "Leg" if z < 0.5 else side + "UpLeg", src="Bottoms", off=0.004, nu=20, nv=3, it=2)
    k.both(one)


def shin(k, col, edge, th=0.02, mat="hard", off=0.012, lo=0.17, hi=0.44):
    def one(s, side):
        k.wrap((s * 0.088, 0.035, lo), (s * 0.093, 0.022, hi), (s * 0.1, -1, 0), -80, 80, th, mat, col, side + "Leg", src="Bottoms+Shoes", off=off, nu=13, nv=9, it=6, shape=lambda a, t: 0.016 * max(0, 1 - abs(a) * 2.2) + 0.006 * sin(t * PI))
        k.wrap((s * 0.092, 0.024, hi - 0.03), (s * 0.093, 0.022, hi - 0.012), (s * 0.1, -1, 0), -70, 70, 0.006, mat, edge, side + "Leg", src="Bottoms+Shoes", off=off + th + 0.008, nu=11, nv=3, it=6)
        for z in (lo + 0.06, hi - 0.06):
            k.wrap((s * 0.09, 0.03, z), (s * 0.09, 0.03, z + 0.025), (0, 1, 0), -105, 105, 0.005, "cloth", RUB, side + "Leg", src="Bottoms+Shoes", off=0.006, nu=14, nv=3, it=3)
    k.both(one)


def thigh(k, col, edge, th=0.022, mat="hard", off=0.012):
    def one(s, side):
        k.wrap((s * 0.1, 0.005, 0.63), (s * 0.108, -0.005, 0.86), (s * 0.45, -1, 0), -72, 72, th, mat, col, side + "UpLeg", src="Bottoms", off=off, nu=13, nv=9, it=8, shape=lambda a, t: 0.008 * sin(t * PI) - 0.01 * abs(a) ** 4)
        k.wrap((s * 0.102, 0.004, 0.665), (s * 0.103, 0.002, 0.685), (s * 0.45, -1, 0), -62, 62, 0.006, mat, edge, side + "UpLeg", src="Bottoms", off=off + th, nu=11, nv=3, it=8)
    k.both(one)


def forearm(k, col, edge, th=0.016, mat="hard", off=0.012, arc=88):
    def one(s, side):
        k.wrap((s * 0.50, 0.073, 1.408), (s * 0.69, 0.06, 1.408), (0, 0.25, 1), -arc, arc, th, mat, col, side + "ForeArm", src="Tops+Gloves", off=off, nu=13, nv=8, it=5, shape=lambda a, t: 0.012 * max(0, 1 - abs(a) * 1.8))
        k.wrap((s * 0.665, 0.062, 1.408), (s * 0.68, 0.061, 1.408), (0, 0.25, 1), -arc * 0.85, arc * 0.85, 0.005, mat, edge, side + "ForeArm", src="Tops+Gloves", off=off + th + 0.004, nu=11, nv=3, it=5)
    k.both(one)


def pauldron(k, col, edge, r=(0.085, 0.09, 0.075), layers=3, mat="hard", grow=0.012):
    """ombreira em lâminas sobrepostas"""
    def one(s, side):
        for i in range(layers):
            c = V((s * (0.218 + i * 0.048), 0.053, 1.418 - i * 0.004))
            q = 1 - i * 0.07
            G = []
            for a in range(8):
                e = rad(-6 + a / 7 * 84)
                row = []
                for b in range(15):
                    t = rad(-108 + b / 14 * 216)
                    row.append(c + V((s * r[0] * q * sin(e) * 0.95, sin(t) * r[1] * q * cos(e * 0.55), cos(t) * r[2] * 1.12 * q * cos(e * 0.55) + 0.012)) )
                G.append(row)
            k.sheet(G, 0.012, mat, col, side + "Arm", out=lambda p, c=c: p - c + V((s * 0.01, 0, 0)))
            k.tube([p + V((0, 0, 0.006)) for p in G[0]], 0.0065, mat, edge, side + "Arm", seg=6, smooth=0)
    k.both(one)


def headset(k, col=RUB, x=0.098):
    k.both(lambda s, _: (k.lathe([(0, 0), (0.034, 0), (0.038, 0.006), (0.036, 0.022), (0.024, 0.03), (0, 0.03)], (s * x, 0.012, 1.645), (s, 0, 0), "hard", col, "Head", 18), k.lathe([(0.018, 0), (0.018, 0.004), (0, 0.004)], (s * (x + 0.029), 0.012, 1.645), (s, 0, 0), "hard", 0x4a4c44, "Head", 12)))
    k.tube([(x + 0.015, -0.01, 1.632), (x - 0.005, -0.075, 1.605), (0.045, -0.122, 1.592)], 0.0035, "hard", BLACK, "Head", 6)
    k.box((0.036, -0.126, 1.591), (0.026, 0.014, 0.013), "hard", BLACK, "Head", bev=0.005)


def radio(k, x=0.135, z=1.33, col=0x2a2c28):
    c, n = k.spot(x, z)
    k.box(c + n * 0.045, (0.05, 0.034, 0.1), "hard", col, "Spine2", bev=0.007)
    k.cyl(c + n * 0.045 + V((0.012, 0, 0.05)), c + n * 0.04 + V((0.02, 0.03, 0.27)), 0.0045, "hard", BLACK, "Spine2", r1=0.002, seg=6)
    k.tube([c + n * 0.06 + V((-0.015, 0, 0.04)), c + n * 0.07 + V((-0.05, 0, 0.09)), (0.07, -0.13, 1.50), (0.08, -0.08, 1.56)], 0.0035, "hard", BLACK, "Spine2", 6)


def helmet(k, col, trim, r=(0.118, 0.143, 0.128), c=(0, -0.004, 1.672), front=22, side=-14, back=-20, bone="Head", rails=True, mount=True, th=0.012, mat="hard"):
    def low(a):
        f, b = max(0, cos(a)), max(0, -cos(a))
        return side + (front - side) * f ** 1.4 + (back - side) * b
    k.dome(c, r, low, th, mat, col, bone, nu=36, nv=10, rim=(mat, trim), shape=lambda a, e: 0.03 * g(deg(e), 12, 14) * max(0, 1 - abs(cos(a)) * 1.2))
    if rails:
        k.both(lambda s, _: k.box((s * (r[0] + 0.011), 0.0, c[2] + 0.018), (0.014, 0.1, 0.022), mat, trim, bone, bev=0.004))
    if mount:
        k.box((0, -r[1] - 0.002, c[2] + 0.078), (0.046, 0.022, 0.05), mat, trim, bone, r=(-0.42, 0, 0), bev=0.005)
        k.box((0, -r[1] - 0.012, c[2] + 0.066), (0.022, 0.016, 0.022), "metal", 0x60625e, bone, r=(-0.42, 0, 0), bev=0.003)


def crest(k, col, r, h, c=(0, -0.004, 1.672), a0=28, a1=205, mat="hard", w=0.017):
    """crista ao longo do topo do capacete, da testa à nuca"""
    G = []
    for i in range(17):
        t = rad(a0 + (a1 - a0) * i / 16)
        d, q = V((0, -cos(t), sin(t))), h * sin(i / 16 * PI) ** 0.6
        o = V(c) + V((0, d.y * r[1], d.z * r[2])) * 1.05
        G.append([o + V((-w, 0, 0)), o + V((-w * 0.6, 0, 0)) + d * q, o + V((w * 0.6, 0, 0)) + d * q, o + V((w, 0, 0))])
    k.sheet(G, 0.004, mat, col, "Head", out=lambda p: p - V(c))


def lens(k, x, y, z, r, col, ring=BLACK, d=(0, -1, 0), bone="Head", depth=0.026, mat="glow"):
    d = V(d).normalized()
    c = V((x, y, z))
    k.lathe([(r * 1.32, 0), (r * 1.38, depth * 0.6), (r * 1.2, depth), (r * 1.02, depth), (r * 0.98, depth * 0.72)], c, d, "hard", ring, bone, 20)
    k.lathe([(r, depth * 0.7), (r * 0.8, depth * 0.86), (r * 0.4, depth * 0.95), (0, depth * 0.98)], c, d, mat, col, bone, 20)


def filters(k, col, dark=BLACK, z=1.585, y=-0.108, x=0.056, r=0.031):
    k.both(lambda s, _: k.lathe([(0.02, 0), (0.022, 0.016), (r, 0.02), (r * 1.06, 0.026), (r * 1.06, 0.044), (r * 0.94, 0.05), (r * 0.8, 0.047), (r * 0.4, 0.049), (0, 0.047)], (s * x * 0.72, y, z), (s * 0.75, -0.8, -0.25), "hard", col, "Head", 20, colf=lambda j: dark if j in (0, 1, 6, 7) else col))


def backpack(k, col, dark, w=0.26, h=0.36, d=0.13, z=1.27, roll=None):
    c, n = k.spot(0, z, False)
    y = c.y + 0.02 + d / 2
    k.box((0, y, z), (w, d, h), "cloth", col, "Spine2", bev=0.035, taper=0.86, seg=3)
    k.box((0, y + d * 0.42, z - h * 0.13), (w * 0.72, 0.06, h * 0.5), "cloth", col, "Spine2", bev=0.022, seg=3)
    k.box((0, y + 0.008, z + h * 0.46), (w * 0.9, d * 1.02, 0.05), "cloth", dark, "Spine2", bev=0.02, seg=3)
    for s in (1, -1):
        k.box((s * (w / 2 + 0.02), y, z - h * 0.2), (0.055, d * 0.8, h * 0.42), "cloth", dark, "Spine2", bev=0.018, seg=3)
        k.box((s * w * 0.24, y + d * 0.5 + 0.004, z + h * 0.18), (0.022, 0.05, h * 0.62), "cloth", dark, "Spine2", bev=0.004)
        k.box((s * w * 0.24, y + d * 0.76, z - 0.01), (0.03, 0.012, 0.022), "hard", BLACK, "Spine2", bev=0.003)
    if roll:
        k.cyl((-w * 0.62, y + 0.01, z + h * 0.6), (w * 0.62, y + 0.01, z + h * 0.6), 0.052, "cloth", roll, "Spine2", seg=20, bev=0.014)
        for s in (1, -1):
            k.cyl((s * w * 0.36 - 0.012, y + 0.01, z + h * 0.6), (s * w * 0.36 + 0.012, y + 0.01, z + h * 0.6), 0.056, "cloth", dark, "Spine2", seg=20)
    k.both(lambda s, _: k.strap([(s * 0.1, 0.2, 1.44), (s * 0.115, 0.1, 1.54), (s * 0.12, 0.0, 1.55), (s * 0.13, -0.1, 1.49), (s * 0.145, -0.14, 1.38), (s * 0.165, -0.1, 1.27), (s * 0.18, 0.0, 1.18)], 0.04, dark, "Spine2", off=0.014, th=0.01))


def fringe(k, pts, col, n, size=(0.012, 0.05), spread=0.4, bone="Head", mat="cloth"):
    """tufos: pele de capuz, folhas de camuflagem"""
    r = k.rnd
    vs, fs, cs = [], [], []
    for i in range(n):
        p, d = pts[r.randrange(len(pts))]
        p = V(p) + V((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * 0.008
        d = (V(d).normalized() + V((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1))) * spread).normalized()
        s = d.cross(V((r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)))).normalized() * size[0] * r.uniform(0.6, 1.3) / 2
        L = size[1] * r.uniform(0.6, 1.35)
        u = d.cross(s).normalized() * L * 0.18
        o = len(vs)
        vs += [p - s, p + s, p + d * L * 0.55 + s * 0.9 + u, p + d * L * 0.55 - s * 0.9 + u, p + d * L]
        fs += [(o, o + 1, o + 2, o + 3), (o + 3, o + 2, o + 4)]
        c = col[r.randrange(len(col))] if isinstance(col, (list, tuple)) else col
        cs += [c, c]
    k.put(vs, fs, mat, 0, bone, lambda i: cs[i])


def hood(k, col, rim, open_=52, puff=0.0, back=1.0, y0=-0.09):
    """capuz: calota com abertura no rosto que desce até os ombros"""
    c = V((0, 0.012, 1.652))
    G = []
    nu, nv = 26, 14
    for j in range(nv):
        t = j / (nv - 1)
        row = []
        for i in range(nu):
            q = max(0.0, min(1.0, (t - 0.42) / 0.3))
            a = (i / (nu - 1) * 2 - 1) * rad(142 + 38 * q * q * (3 - 2 * q))  # fecha na nuca
            # arco do rosto (t=0) até a nuca (t=1)
            f = -cos(rad(open_) + t * (PI - rad(open_)) * 0.98)
            r = math.sqrt(max(0, 1 - f * f))
            x = sin(a) * (0.128 + puff) * r ** 0.8
            z = cos(a) * ((0.152 if cos(a) > 0 else 0.115) + puff) * r ** 0.8
            y = f * (0.142 + puff) * back
            p = c + V((x, y, z))
            if z < -0.02:  # abre para os ombros
                q = min(1, (-z - 0.02) / 0.1)
                p.x *= 1 + 0.55 * q * q
                p.z -= 0.035 * q
                p.y += 0.012 * q
            fold = 0.010 * sin(a * 7 + t * 5) * sin(t * PI) + 0.016 * g(sin(a), 0, 0.1) * max(0, cos(a)) * (1 - 0.5 * t)
            p += V((x, y * 0.6, z)).normalized() * fold + V((0, 0.03 * g(a, 0, 0.7) * t * (1 - t) * 3, 0))
            row.append(p)
        G.append(row)
    k.sheet(G, 0.009, "cloth", col, lambda p: {"Head": 1.0} if p.z > 1.6 else {"Head": 0.45, "Neck": 0.3, "Spine2": 0.25} if p.z > 1.54 else {"Spine2": 0.75, "Neck": 0.25}, out=lambda p: p - c)
    k.tube(G[0], 0.011, "cloth", rim, lambda p: {"Head": 1.0} if p.z > 1.58 else {"Head": 0.5, "Spine2": 0.5}, seg=8, smooth=0)
    return G


def collar(k, col, r=0.105, z=1.505, h=0.055, folds=3, mat="cloth", tail=None):
    """cachecol ou gola enrolada"""
    for i in range(folds):
        pts = []
        for a in range(16):
            t = a / 16 * 2 * PI
            q = r * (1 - 0.06 * i) + 0.006 * sin(t * 3 + i * 2)
            pts.append((sin(t) * q * 1.02, 0.022 - cos(t) * q * 1.08, z + i * h / folds + 0.012 * cos(t + i) - 0.012 * max(0, cos(t))))
        k.tube(pts, 0.021 - 0.002 * i, mat, col, lambda p: {"Neck": 0.55, "Spine2": 0.45}, seg=8, smooth=2, closed=True)
    if tail:
        G = [[V((tail * 0.05 + (i - 1.5) * 0.026 + 0.008 * sin(j * 1.3), 0.155 + j * 0.018 + 0.006 * sin(i * 2 + j), z + 0.01 - j * 0.04)) for i in range(4)] for j in range(8)]
        k.sheet(G, 0.006, mat, col, "Spine2", out=V((0, 1, 0)))


def cloak(k, col, zlo=0.72, wide=1.0, th=0.007, arc=100, colf=None, wave=0.018):
    c = V((0, 0.02, 0))
    G = []
    for j in range(13):
        t = j / 12
        z = 1.525 - (1.525 - zlo) * t
        row = []
        for i in range(21):
            a = (i / 20 * 2 - 1) * rad(arc)
            r = 0.135 + 0.11 * min(1, t * 3.2) ** 0.7 + 0.085 * t * wide + wave * sin(a * 7 + t * 2) * t
            sx = 1.0 + 0.32 * g(t, 0.16, 0.2)
            row.append(c + V((sin(a) * r * sx, cos(a) * r * 0.92, z + 0.02 * cos(a * 5) * (t > 0.9))))
        G.append(row)
    def w(p):
        if p.z > 1.3: return {"Spine2": 1.0}
        if p.z > 1.1: return {"Spine1": (1.3 - p.z) * 5, "Spine2": 1 - (1.3 - p.z) * 5}
        h = min(1, (1.1 - p.z) * 6)
        L = min(0.4, max(0, (0.95 - p.z) * 1.6)) * min(1, abs(p.x) * 6)
        return {"Spine1": (1 - h) * (1 - L), "Hips": h * (1 - L), ("Left" if p.x > 0 else "Right") + "UpLeg": L}
    k.sheet(G, th, "cloth", col, w, out=lambda p: p - V((0, 0.02, p.z)), colf=colf)
    return G, w


# ───────── soldado: colete, mochila, rádio; três cabeças ─────────
def grunt(k):
    TAN, DK = 0x6e6547, 0x4a4632
    carrier(k, TAN, DK)
    belt(k, DK)
    backpack(k, 0x676044, DK, w=0.25, h=0.33, d=0.11, z=1.285, roll=0x575a3c)
    radio(k)
    knee(k, 0x3e3d31, RUB)
    k.pouch(-0.155, 1.165, (0.06, 0.1, 0.045), TAN, bone="Spine1", off=0.02)
    # granadas e lanterna no peito
    c, n = k.spot(-0.1, 1.36)
    k.lathe([(0, -0.03), (0.018, -0.026), (0.024, 0), (0.018, 0.026), (0.008, 0.032), (0.008, 0.045), (0, 0.045)], c + n * 0.052, (0, 0, 1), "hard", 0x3f4a2a, "Spine2", 14)
    k.both(lambda s, side: k.wrap((s * 0.44, 0.075, 1.408), (s * 0.505, 0.075, 1.408), (0, 0.9, 0.35), -66, 66, 0.013, "hard", 0x3e3d31, side + "ForeArm", src="Tops", off=0.01, nu=9, nv=7, shape=lambda a, t: 0.012 * (1 - a * a) * sin(t * PI)))


def grunt_a(k):  # capacete original com fone, suporte e contrapeso
    headset(k, x=0.112)
    k.box((0, -0.118, 1.775), (0.04, 0.026, 0.042), "hard", BLACK, "Head", r=(-0.6, 0, 0), bev=0.005)
    k.box((0, 0.124, 1.69), (0.085, 0.024, 0.045), "cloth", 0x4a4632, "Head", bev=0.009)
    k.both(lambda s, _: k.box((s * 0.121, -0.02, 1.70), (0.012, 0.09, 0.018), "hard", BLACK, "Head", bev=0.003))


def grunt_b(k):  # chapéu de selva
    c = V((0, -0.006, 1.722))
    k.lathe([(0.108, -0.01), (0.112, 0.018), (0.108, 0.06), (0.092, 0.078), (0.05, 0.086), (0, 0.087)], c, (0, 0.05, 1), "cloth", 0x67663f, "Head", 26)
    G = []
    for j in range(5):
        r = 0.106 + j * 0.018
        G.append([c + V((sin(i / 32 * 2 * PI) * r, -cos(i / 32 * 2 * PI) * r * 1.1, 0.002 - j * j * 0.0014 + 0.009 * sin(i / 32 * 2 * PI * 2 + 1.5) * j / 4)) for i in range(32)])
    k.sheet(G, 0.006, "cloth", 0x5c5b38, "Head", closed=True, out=V((0, 0, 1)))
    k.lathe([(0.1125, 0), (0.115, 0.004), (0.115, 0.018), (0.112, 0.022)], c + V((0, 0, 0.002)), (0, 0.05, 1), "cloth", 0x3b3a26, "Head", 26)
    headset(k, x=0.094)
    # óculos escuros
    k.both(lambda s, _: k.box((s * 0.034, -0.121, 1.672), (0.052, 0.012, 0.03), "visor", 0x0a0c0e, "Head", r=(0, 0, s * 0.28), bev=0.006))
    k.box((0, -0.127, 1.677), (0.02, 0.008, 0.008), "hard", BLACK, "Head", bev=0.002)
    k.both(lambda s, _: k.box((s * 0.078, -0.066, 1.677), (0.006, 0.1, 0.008), "hard", BLACK, "Head", r=(0, 0, s * 0.24), bev=0.002))


def grunt_c(k):  # capacete de corte alto com visão noturna
    helmet(k, 0x5d5b43, 0x2c2b24, r=(0.114, 0.138, 0.124), side=2, back=-16, front=24)
    headset(k, x=0.1)
    k.box((0, -0.165, 1.728), (0.05, 0.05, 0.02), "hard", BLACK, "Head", bev=0.005)
    for s in (1, -1):
        k.lathe([(0, 0), (0.019, 0), (0.021, 0.01), (0.019, 0.05), (0.023, 0.054), (0.023, 0.068), (0.017, 0.07)], (s * 0.031, -0.155, 1.70), (0, -1, -0.12), "hard", BLACK, "Head", 16)
        k.lathe([(0.018, 0.064), (0, 0.067)], (s * 0.031, -0.155, 1.70), (0, -1, -0.12), "glow", 0x30c860, "Head", 16)
    k.box((0, 0.142, 1.70), (0.07, 0.03, 0.05), "hard", 0x2c2b24, "Head", bev=0.008)


# ───────── assaltante: capuz, máscara de caveira, jaqueta vermelha ─────────
def rusher(k):
    RED, DRED, BK = 0x74160f, 0x480d0a, 0x1d1c1e
    # jaqueta curta aberta sobre o colete preto
    jk = lambda p: 0x4e0e0a if p.z < 1.13 else RED
    k.shell("Tops", [(V((0, 0, 1.06)), V((0, 0, -1))), (V((0.40, 0, 0)), V((1, 0, 0))), (V((-0.40, 0, 0)), V((-1, 0, 0)))], 0.011, "cloth", RED, colf=jk, puff=lambda p: 0.007 * max(0, sin(p.x * 55)) * (abs(p.x) > 0.22), it=4)
    k.both(lambda s, side: k.wrap((s * 0.385, 0.068, 1.414), (s * 0.41, 0.07, 1.412), (0, 0, 1), 0, 360, 0.008, "cloth", DRED, side + "Arm", src="Tops", off=0.014, nu=20, nv=4))
    # peitoral preto e porta-carregadores
    k.plate((0, 0, 1.30), (0, 1, 0), 0.25, 0.27, 0.024, "cloth", BK, "Spine2", keep=torso, off=0.018, trim=lambda y: 1 - 0.25 * max(0, y), n=11)
    k.wrap((0, 0, 1.11), (0, 0.01, 1.2), (0, -1, 0), 0, 360, 0.012, "cloth", BK, "Spine1", keep=torso, off=0.016, nu=32, nv=4, it=6)
    for i in range(4):
        x = (i - 1.5) * 0.062
        k.pouch(x, 1.165, (0.054, 0.13, 0.034), 0x2a292b, bone="Spine1", off=0.034, flap=0x232224)
        c, n = k.spot(x, 1.24)
        k.box(c + n * 0.05, (0.026, 0.02, 0.05), "metal", 0x3a3a3e, "Spine1", bev=0.004)
    k.both(lambda s, _: k.strap([(s * 0.09, -0.17, 1.41), (s * 0.105, -0.10, 1.50), (s * 0.1, 0.05, 1.56), (s * 0.05, 0.16, 1.46), (-s * 0.1, 0.18, 1.2)], 0.045, BK, "soft", off=0.02, th=0.01))
    # faca no peito e braçadeira
    c, n = k.spot(0.085, 1.36)
    k.box(c + n * 0.05, (0.026, 0.016, 0.12), "hard", BLACK, "Spine2", r=(0, 0.35, 0), bev=0.005)
    k.box(c + n * 0.056 + V((-0.03, 0, -0.085)), (0.02, 0.016, 0.07), "metal", 0x6a6460, "Spine2", r=(0, 0.35, 0), bev=0.005)
    belt(k, BK, 0x7a7672)
    collar(k, 0x3a0f0d, r=0.112, z=1.49, h=0.07, tail=-1)
    hood(k, 0x64130e, 0x2a0a09, open_=50, puff=0.004)
    # caveira balística
    def bone(a, e):
        s = 0.012 * g(abs(a), 0, 60) * g(e, 26, 10)
        s += 0.011 * g(abs(a), 47, 14) * g(e, -4, 9)            # maçãs do rosto
        s -= 0.024 * g(abs(a), 21, 11) * g(e, 12, 9)           # órbitas
        s += 0.014 * g(a, 0, 6) * g(e, 8, 13)                  # nariz
        s -= 0.016 * g(abs(a), 4.5, 4) * g(e, -4.5, 5)
        s += 0.006 * abs(sin(rad(a * 9))) * g(e, -26, 7) * (abs(a) < 38)  # dentes
        s -= 0.007 * g(e, -26, 2.2) * (abs(a) < 38)
        return s
    def tone(a, e):
        if g(abs(a), 21, 12) * g(e, 12, 9.5) > 0.38 or g(abs(a), 4.5, 5) * g(e, -4.5, 6) > 0.45: return 0x0c0a0a
        if abs(a) < 38 and abs(e + 26) < 3: return 0x241c18
        return 0xa99c86 if e < 26 else 0x8a7d6a
    k.face(0.012, 0.009, "hard", 0xb9ab96, w=68, lo=-40, hi=36, sculpt=bone, colf=tone, n=40, it=9)
    k.both(lambda s, _: k.lathe([(0.0115, 0), (0.009, 0.004), (0, 0.006)], (s * 0.0355, -0.113, 1.662), (s * 0.3, -1, 0), "glow", 0xff2a12, "Head", 14))
    forearm(k, 0x26262a, RED, arc=100)
    knee(k, 0x26262a, RUB, 1.1)
    shin(k, 0x26262a, RED, th=0.014, lo=0.19, hi=0.39)
    k.pouch(0.14, 0.93, (0.07, 0.11, 0.05), BK, bone="Hips", src="Tops+Bottoms", off=0.02)


# ───────── atirador: traje de folhas, véu e mira iluminada ─────────
def marksman(k):
    LV = [0x4d5a2c, 0x5f6a34, 0x3a4524, 0x7b6b42, 0x6a6a38, 0x8a7a4a, 0x2f3a20]
    H = hood(k, 0x3f4826, 0x353c20, open_=58, puff=0.014)
    G, w = cloak(k, 0x434a28, zlo=0.74, wide=0.9, arc=112)
    pts = [(p, V((p.x, p.y, 0)).normalized() * 0.7 + V((0, 0, -1))) for r in G for p in r]
    fringe(k, pts, LV, 900, (0.022, 0.095), 0.45, w)
    hp = [(p, (p - V((0, 0.02, 1.62))).normalized() + V((0, 0.3, -0.7))) for r in H for p in r]
    fringe(k, hp, LV, 420, (0.016, 0.06), 0.5, lambda p: {"Head": 1.0} if p.z > 1.58 else {"Spine2": 0.6, "Head": 0.4})
    k.both(lambda s, side: fringe(k, [(V((s * x, 0.055 + 0.075 * sin(a), 1.418 + 0.075 * cos(a))), (0, sin(a), cos(a) - 0.6)) for x in [0.2 + i * 0.035 for i in range(13)] for a in (-1.2, -0.6, 0, 0.6, 1.2)], LV, 170, (0.02, 0.075), 0.6, lambda p: {side + "Arm": 1.0} if abs(p.x) < 0.45 else {side + "ForeArm": 1.0}))
    k.face(0.007, 0.006, "cloth", 0x39401f, w=70, lo=-46, hi=10, it=9)
    # monóculo eletrônico
    k.strap([(0.11, 0.0, 1.70), (0.07, -0.09, 1.70), (0, -0.12, 1.70), (-0.07, -0.09, 1.70), (-0.11, 0.0, 1.70)], 0.022, BLACK, "Head", src="Body+Masks", off=0.01)
    lens(k, -0.034, -0.112, 1.668, 0.018, 0x50c8ff, depth=0.05)
    lens(k, 0.034, -0.112, 1.668, 0.013, 0x183040, depth=0.022, mat="visor")
    belt(k, 0x4a452c)
    for i in range(3):
        k.pouch((i - 1) * 0.08, 1.12, (0.066, 0.1, 0.032), 0x565030, bone="Spine1", off=0.01)
    k.strap([(0.12, -0.14, 1.47), (0.02, -0.18, 1.33), (-0.1, -0.16, 1.18), (-0.17, -0.06, 1.08)], 0.05, 0x3a3622, "soft", off=0.01, th=0.012)
    for i in range(7):  # cartuchos na bandoleira
        t = i / 6
        c, n = k.spot(0.085 - t * 0.17, 1.42 - t * 0.21)
        k.cyl(c + n * 0.028 + V((-0.012, 0, -0.02)), c + n * 0.028 + V((0.014, 0, 0.022)), 0.0065, "metal", 0xb08a3c, "Spine2", r1=0.004, seg=8)
    knee(k, 0x3a3a26, RUB)


# ───────── pesado: traje antibomba com lança-foguetes nas costas ─────────
def armor(k, c, big=1.0, mat="hard"):
    """couraça comum ao pesado e aos chefes. c: main, edge, dark"""
    m, e, d = c
    k.shell("Tops", [(V((0, 0, 0.99)), V((0, 0, -1))), (V((0.64, 0, 0)), V((1, 0, 0))), (V((-0.64, 0, 0)), V((-1, 0, 0)))], 0.018, "cloth", d, it=2, sub=0, puff=lambda p: 0.006 * abs(sin(p.x * 48)) * (abs(p.x) > 0.24) + 0.004 * abs(sin(p.z * 60)) * (abs(p.x) < 0.2))
    tr = lambda y: 1 - 0.3 * max(0, y) ** 1.5 - 0.1 * max(0, -y)
    k.plate((0, 0, 1.325), (0, 1, 0), 0.41, 0.25, 0.034, mat, m, "Spine2", keep=torso, off=0.03, trim=tr, n=15, it=8, sculpt=lambda x, y: 0.022 * (1 - x * x) * (1 - 0.4 * y) + 0.012 * max(0, 1 - abs(x) * 7))
    k.plate((0, 0, 1.33), (0, -1, 0), 0.40, 0.30, 0.03, mat, m, "Spine2", keep=torso, off=0.028, trim=tr, n=12, it=8)
    k.plate((0, 0, 1.428), (0, 1, 0), 0.25, 0.018, 0.01, mat, e, "Spine2", keep=torso, off=0.078, n=8, rnd=0.1, it=14)
    for i in range(3):  # abdômen em lâminas
        k.wrap((0, 0, 1.03 + i * 0.058), (0, 0.005, 1.082 + i * 0.058), (0, -1, 0), -78, 78, 0.02, mat, m, "Spine" if i < 1 else "Spine1", keep=torso, off=0.034 - i * 0.003, nu=15, nv=5, it=6, shape=lambda a, t: 0.012 * (1 - a * a) + 0.008 * sin(t * PI))
    k.wrap((0, 0, 0.95), (0, 0, 1.015), (0, -1, 0), 0, 360, 0.018, "hard", d, "Hips", src="Tops+Bottoms", keep=torso, off=0.018, nu=32, nv=5, it=5)
    # saiote: frente, costas e lados
    for a, w_, bone in ((0, 0.13, "Hips"), (180, 0.17, "Hips")):
        G = [[V((sin(rad(a)) * 0 + (i / 5 - 0.5) * w_ * (1 - 0.45 * j / 5), (-1 if a == 0 else 1) * (0.175 + 0.012 * j / 5 - 0.03 * abs(i / 5 - 0.5)), 0.965 - j * 0.036)) for i in range(6)] for j in range(6)]
        k.sheet(G, 0.016, mat, m, bone, out=V((0, -1 if a == 0 else 1, 0)))
    thigh(k, m, e, mat=mat, th=0.024 * big, off=0.016)
    knee(k, m, d, 1.15)
    shin(k, m, e, mat=mat, th=0.022 * big, off=0.014)
    def back(s, side):
        k.wrap((s * 0.1, 0.005, 0.62), (s * 0.104, 0.0, 0.84), (s * 0.3, 1, 0), -68, 68, 0.018, mat, m, side + "UpLeg", src="Bottoms", off=0.012, nu=11, nv=6, it=8)
        k.wrap((s * 0.088, 0.035, 0.2), (s * 0.093, 0.022, 0.43), (0, 1, 0), -74, 74, 0.018, mat, m, side + "Leg", src="Bottoms+Shoes", off=0.012, nu=11, nv=7, it=8, shape=lambda a, t: 0.012 * sin(t * PI))
    k.both(back)
    forearm(k, m, e, mat=mat, th=0.02 * big, off=0.024, arc=125)
    pauldron(k, m, e, r=(0.098 * big, 0.108 * big, 0.092 * big), mat=mat)
    k.both(lambda s, side: k.wrap((s * 0.443, 0.075, 1.408), (s * 0.5, 0.075, 1.408), (0, 0.8, 0.5), -80, 80, 0.016, mat, d, side + "ForeArm", src="Tops", off=0.026, nu=9, nv=7, shape=lambda a, t: 0.016 * (1 - a * a) * sin(t * PI)))
    k.both(lambda s, side: k.plate((s * 0.088, -0.05, 0.13), (0, 0.5, -1), 0.1, 0.15, 0.014, mat, m, side + "Foot", src="Shoes", up=(0, 0, 1), off=0.006, n=8, it=4))


def gorget(k, m, e, r=0.15, h=0.085, mat="hard"):
    G = []
    for j in range(5):
        t = j / 4
        G.append([V((sin(i / 28 * 2 * PI) * (r + 0.035 * t), 0.03 - cos(i / 28 * 2 * PI) * (r + 0.03 * t), 1.475 + h * t * (0.75 + 0.25 * abs(sin(i / 28 * PI))) - 0.02 * max(0, cos(i / 28 * 2 * PI)))) for i in range(28)])
    k.sheet(G, 0.016, mat, m, "Spine2", closed=True, out=lambda p: p - V((0, 0.03, p.z)))
    k.tube(G[-1], 0.01, mat, e, "Spine2", seg=6, smooth=0, closed=True)


def tubes(k, m, e, tip, n=4, z=1.33):
    """mochila lançadora com foguetes à mostra"""
    k.box((0, 0.285, z - 0.03), (0.36, 0.15, 0.34), "hard", m, "Spine2", bev=0.025, seg=3)
    k.box((0, 0.365, z - 0.09), (0.24, 0.03, 0.16), "hard", 0x1c1d20, "Spine2", bev=0.01)
    for i in range(3):
        k.box((0, 0.382, z - 0.13 + i * 0.04), (0.19, 0.01, 0.014), "metal", 0x55585c, "Spine2", bev=0.003)
    for i in range(n):
        x = (i - (n - 1) / 2) * 0.088
        c = V((x, 0.285, z + 0.13))
        k.lathe([(0.041, 0), (0.041, 0.10), (0.044, 0.104), (0.044, 0.122), (0.036, 0.124), (0.034, 0.05)], c, (0, 0.12, 1), "metal", 0x3c4046, "Spine2", 18)
        k.lathe([(0.030, 0.05), (0.030, 0.135), (0.024, 0.165), (0.012, 0.196), (0, 0.206)], c, (0, 0.12, 1), "hard", tip, "Spine2", 16)
        k.lathe([(0.0305, 0.118), (0.0315, 0.12), (0.0315, 0.13), (0.0305, 0.132)], c, (0, 0.12, 1), "hard", 0xe8e0d0, "Spine2", 16)
    k.box((0, 0.285, z + 0.158), (0.37, 0.1, 0.022), "hard", e, "Spine2", bev=0.006)


def heavy(k):
    M, E, D = 0x4b5a48, 0xd0861c, 0x262a26
    armor(k, (M, E, D))
    gorget(k, M, E, r=0.158, h=0.1)
    tubes(k, 0x3e4a3c, E, 0xb8301c)
    c = V((0, -0.002, 1.668))
    k.dome(c, (0.142, 0.158, 0.146), lambda a: -48 + (62 if cos(a) > 0.62 else 62 * max(0, (cos(a) - 0.35) / 0.27)), 0.016, "hard", M, "Head", nu=40, nv=12, rim=("hard", D))
    crest(k, D, (0.142, 0.158, 0.146), 0.016, c=(0, -0.002, 1.668), a0=48, w=0.03)
    # visor espesso com moldura
    G = [[c + V((sin(rad(-52 + i * 8)) * 0.147, -cos(rad(-52 + i * 8)) * 0.163, -0.075 + j * 0.026)) * (1.0) for i in range(14)] for j in range(5)]
    k.sheet(G, 0.012, "visor", 0x10241c, "Head", out=V((0, -1, 0)))
    ring = G[0] + [r[-1] for r in G[1:-1]] + G[-1][::-1] + [r[0] for r in G[1:-1]][::-1]
    k.tube([p + (p - c).normalized() * 0.008 for p in ring], 0.011, "hard", D, "Head", seg=6, smooth=0, closed=True)
    k.sheet([[c + V((sin(rad(-34 + i * 7.5)) * 0.161, -cos(rad(-34 + i * 7.5)) * 0.177, -0.026 + j * 0.011)) for i in range(10)] for j in range(2)], 0.004, "glow", 0xffa030, "Head", out=V((0, -1, 0)))
    k.lathe([(0.03, 0), (0.034, 0.012), (0.03, 0.02), (0, 0.022)], (0.148, 0.01, 1.66), (1, 0, 0), "metal", 0x55585c, "Head", 16)
    k.lathe([(0.03, 0), (0.034, 0.012), (0.03, 0.02), (0, 0.022)], (-0.148, 0.01, 1.66), (-1, 0, 0), "metal", 0x55585c, "Head", 16)
    k.box((0.115, -0.09, 1.79), (0.036, 0.075, 0.04), "hard", D, "Head", bev=0.008)
    k.lathe([(0.015, 0), (0, 0.003)], (0.115, -0.129, 1.79), (0, -1, 0), "glow", 0xfff0d0, "Head", 14)
    k.both(lambda s, _: k.tube([(s * 0.1, 0.27, 1.45), (s * 0.17, 0.2, 1.56), (s * 0.14, 0.09, 1.62)], 0.013, "hard", BLACK, lambda p: {"Head": 1.0} if p.z > 1.6 else {"Spine2": 1.0}, 10))


# ───────── chefes ─────────
def pistons(k, col=0x7c8084, dark=0x2a2c30):
    """exoesqueleto: vigas e pistões ao longo das pernas e braços"""
    def one(s, side):
        k.box((s * 0.205, 0.0, 0.90), (0.04, 0.11, 0.09), "metal", dark, "Hips", bev=0.012)
        k.lathe([(0.04, 0), (0.044, 0.01), (0.036, 0.026), (0, 0.028)], (s * 0.222, 0, 0.90), (s, 0, 0), "metal", col, "Hips", 18)
        k.cyl((s * 0.212, 0.012, 0.86), (s * 0.176, 0.026, 0.54), 0.017, "metal", dark, side + "UpLeg", seg=12)
        k.cyl((s * 0.212, -0.022, 0.84), (s * 0.18, -0.014, 0.66), 0.011, "metal", col, side + "UpLeg", seg=10)
        k.lathe([(0.036, 0), (0.04, 0.01), (0.03, 0.022), (0, 0.024)], (s * 0.165, 0.022, 0.50), (s, 0, 0), "metal", col, side + "Leg", 18)
        k.cyl((s * 0.17, 0.028, 0.46), (s * 0.148, 0.045, 0.16), 0.016, "metal", dark, side + "Leg", seg=12)
        k.cyl((s * 0.172, 0.062, 0.44), (s * 0.155, 0.066, 0.27), 0.01, "metal", col, side + "Leg", seg=10)
        k.cyl((s * 0.27, 0.135, 1.42), (s * 0.45, 0.145, 1.41), 0.014, "metal", dark, side + "Arm", seg=10)
        k.cyl((s * 0.49, 0.145, 1.415), (s * 0.69, 0.12, 1.41), 0.013, "metal", col, side + "ForeArm", seg=10)
        k.lathe([(0.03, 0), (0.032, 0.012), (0.022, 0.02), (0, 0.021)], (s * 0.468, 0.14, 1.41), (0, 1, 0), "metal", col, side + "ForeArm", 16)
    k.both(one)


def core(k, col, m=0x2a2c30):
    """núcleo do peito: o anel fica aqui; o brilho que pulsa é feito no jogo"""
    c, n = k.spot(0, 1.30)
    c = V((0, c.y - 0.098, 1.30))
    k.lathe([(0.052, -0.02), (0.07, 0.0), (0.074, 0.016), (0.062, 0.026), (0.05, 0.022), (0.046, 0.006)], c, (0, -1, 0), "metal", m, "Spine2", 26)
    for i in range(6):
        a = i / 6 * 2 * PI
        k.lathe([(0.0065, 0.018), (0.0065, 0.03), (0, 0.031)], c + V((cos(a) * 0.062, 0, sin(a) * 0.062)), (0, -1, 0), "metal", 0x9a9ea2, "Spine2", 6)
    k.lathe([(0.046, 0.008), (0.03, 0.006), (0, 0.005)], c, (0, -1, 0), "glow", col, "Spine2", 24)


def boss_helm(k, m, e, glow, d=0x1a1b1e, eyes="slit"):
    c = V((0, -0.002, 1.672))
    k.dome(c, (0.128, 0.15, 0.136), lambda a: -42 + 50 * max(0, min(1, (cos(a) - 0.4) / 0.25)), 0.014, "metal", m, "Head", nu=40, nv=12, rim=("metal", d), shape=lambda a, e_: 0.05 * g(sin(a), 0, 0.13) * (e_ > 0.3))
    # queixeira facetada
    def jaw(a, e_):
        return 0.012 + 0.018 * g(a, 0, 9) + 0.01 * g(abs(a), 36, 10) * g(e_, -26, 14)
    k.face(0.02, 0.012, "metal", m, w=70, lo=-50, hi=0, sculpt=jaw, n=20, it=12)
    for s in (1, -1):
        for i in range(3):
            k.box((s * (0.022 + i * 0.017), -0.166 + i * 0.012, 1.588), (0.007, 0.012, 0.042 - i * 0.006), "hard", 0x0c0c0e, "Head", r=(0, s * 0.15, 0), bev=0.002)
    if eyes == "slit":
        k.sheet([[c + V((sin(rad(-44 + i * 8)) * 0.125, -cos(rad(-44 + i * 8)) * 0.148, -0.034 + j * 0.018 + 0.012 * abs(-44 + i * 8) / 44)) for i in range(12)] for j in range(4)], 0.006, "hard", 0x0c0d10, "Head", out=V((0, -1, 0)))
        k.both(lambda s, _: k.sheet([[c + V((s * sin(rad(9 + i * 5)) * 0.133, -cos(rad(9 + i * 5)) * 0.157, -0.016 + j * (0.013 - i * 0.0008) + i * 0.0025)) for i in range(6)] for j in range(2)], 0.004, "glow", glow, "Head", out=V((0, -1, 0))))


def horn(k, pts, r, col, bone="Head"):
    n = len(pts)
    P3 = [V(p) for p in pts]
    vs = []
    for i, p in enumerate(P3):
        d = (P3[min(n - 1, i + 1)] - P3[max(0, i - 1)]).normalized()
        q = Kit.frame(d)
        R = max(0.0015, r * (1 - (i / (n - 1)) ** 1.3))
        vs += [p + q @ V((cos(a / 12 * 2 * PI) * R, sin(a / 12 * 2 * PI) * R, 0)) for a in range(12)]
    fs = [(i * 12 + a, i * 12 + (a + 1) % 12, (i + 1) * 12 + (a + 1) % 12, (i + 1) * 12 + a) for i in range(n - 1) for a in range(12)]
    k.put(vs, fs, "metal", col, bone)


def arc3(a, b, c, n=9):
    a, b, c = V(a), V(b), V(c)
    return [a * (1 - t) ** 2 + b * 2 * t * (1 - t) + c * t * t for t in [i / (n - 1) for i in range(n)]]


def boss_juggernaut(k):
    M, E, G = 0x2c2e36, 0xc8922a, 0xff2010
    armor(k, (M, E, 0x17181b), 1.08, "metal"); gorget(k, M, E, r=0.156); pistons(k); core(k, G)
    boss_helm(k, M, E, G)
    k.both(lambda s, _: horn(k, arc3((s * 0.112, -0.02, 1.76), (s * 0.24, -0.02, 1.80), (s * 0.215, -0.09, 1.96)), 0.028, E))
    tubes(k, M, E, 0xc83018)
    k.both(lambda s, side: [horn(k, [V((s * (0.235 + i * 0.05), 0.05, 1.515 - i * 0.008)) + V((s * 0.02, 0, 0.1)) * (j / 5) for j in range(6)], 0.02, E, side + "Arm") for i in range(3)])


def boss_ram(k):
    M, E, G = 0x24486a, 0xe0b428, 0x40c8ff
    armor(k, (M, E, 0x14202c), 1.1, "metal"); gorget(k, M, E, r=0.156); pistons(k, 0xa8acb0); core(k, G)
    boss_helm(k, M, E, G)
    k.both(lambda s, _: horn(k, [V((s * (0.115 + 0.085 * sin(t * 1.25)), 0.02 + 0.12 * sin(t * 1.5) - 0.045 * t * t, 1.745 + 0.05 * sin(t * 1.9) - 0.055 * t)) for t in [i / 13 * 2.35 for i in range(14)]], 0.042, 0xc9bfa4))
    # aríete no ombro esquerdo, turbina nas costas
    k.lathe([(0.12, 0), (0.15, 0.03), (0.15, 0.065), (0.11, 0.1), (0.05, 0.125), (0, 0.13)], (0.29, 0.03, 1.46), (0.75, -0.55, 0.35), "metal", E, "LeftArm", 24, colf=lambda j: 0x1a1c20 if j == 1 else E)
    for a in range(8):
        t = a / 8 * 2 * PI
        F = Kit.frame(V((0.75, -0.55, 0.35)))
        k.lathe([(0.012, 0.055), (0.012, 0.085), (0, 0.09)], V((0.29, 0.03, 1.46)) + F @ V((cos(t) * 0.125, sin(t) * 0.125, 0)), (0.75, -0.55, 0.35), "metal", 0x9a9ea2, "LeftArm", 8)
    k.box((0, 0.27, 1.34), (0.3, 0.12, 0.3), "metal", M, "Spine2", bev=0.03, seg=3)
    for s in (1, -1):
        k.lathe([(0.055, 0), (0.07, 0.03), (0.07, 0.15), (0.056, 0.19), (0.048, 0.19), (0.05, 0.1)], (s * 0.085, 0.3, 1.32), (s * 0.12, 0.8, -0.6), "metal", 0x585c62, "Spine2", 22)
        k.lathe([(0.05, 0.12), (0.03, 0.1), (0, 0.095)], (s * 0.085, 0.3, 1.32), (s * 0.12, 0.8, -0.6), "glow", G, "Spine2", 20)


def boss_stoker(k):
    M, E, G = 0x4a3a30, 0x8e4a24, 0xff8010
    armor(k, (M, E, 0x1c1613), 1.08, "metal"); gorget(k, M, E, r=0.156); pistons(k, 0x8a6a48, 0x2c221c); core(k, G)
    # máscara de gás soldada, com grelha em brasa
    c = V((0, -0.002, 1.672))
    k.dome(c, (0.132, 0.152, 0.14), lambda a: -40 + 70 * max(0, min(1, (cos(a) - 0.35) / 0.3)), 0.014, "metal", M, "Head", nu=40, nv=12, rim=("metal", E))
    k.face(0.016, 0.012, "hard", 0x231d19, w=66, lo=-48, hi=34, n=20, it=14)
    k.both(lambda s, _: lens(k, s * 0.043, -0.128, 1.676, 0.027, G, ring=E, d=(s * 0.28, -1, 0)))
    filters(k, 0x5a4436, r=0.036, y=-0.125)
    k.lathe([(0.026, 0), (0.03, 0.03), (0.024, 0.04), (0, 0.04)], (0, -0.13, 1.60), (0, -1, -0.2), "metal", E, "Head", 18)
    crest(k, E, (0.132, 0.152, 0.14), 0.02, a0=48, mat="metal", w=0.02)
    # caldeira com chaminés
    k.lathe([(0, 0), (0.13, 0), (0.15, 0.02), (0.15, 0.30), (0.13, 0.34), (0.06, 0.37), (0, 0.375)], (0, 0.31, 1.12), (0, 0, 1), "metal", M, "Spine2", 28, colf=lambda j: E if j in (1, 3) else M)
    for z in (1.18, 1.27, 1.36):
        k.tube([(sin(a / 24 * 2 * PI) * 0.153, 0.31 - cos(a / 24 * 2 * PI) * 0.153, z) for a in range(24)], 0.009, "metal", E, "Spine2", 6, 0, True)
    k.lathe([(0.066, 0), (0.07, 0.02), (0.054, 0.024), (0.05, 0.012)], (0, 0.45, 1.25), (0, 1, 0), "metal", E, "Spine2", 22)
    k.lathe([(0.052, 0.014), (0, 0.016)], (0, 0.45, 1.25), (0, 1, 0), "glow", 0xff5a10, "Spine2", 20)
    for i in range(3):
        k.box(((i - 1) * 0.03, 0.472, 1.25), (0.008, 0.01, 0.1), "metal", 0x1c1613, "Spine2", bev=0.002)
    k.both(lambda s, _: (k.tube([(s * 0.09, 0.3, 1.45), (s * 0.1, 0.32, 1.60), (s * 0.115, 0.35, 1.78)], 0.032, "metal", 0x5c4a3e, "Spine2", 14), k.lathe([(0.032, 0), (0.044, 0.01), (0.044, 0.04), (0.034, 0.04), (0.03, 0.0)], (s * 0.115, 0.35, 1.77), (s * 0.05, 0.15, 1), "metal", E, "Spine2", 18), k.lathe([(0.032, 0.022), (0, 0.02)], (s * 0.115, 0.35, 1.77), (s * 0.05, 0.15, 1), "glow", 0xff4a08, "Spine2", 16)))
    k.both(lambda s, _: k.tube([(s * 0.05, -0.17, 1.575), (s * 0.13, -0.15, 1.50), (s * 0.2, 0.02, 1.53), (s * 0.14, 0.25, 1.42)], 0.015, "hard", BLACK, lambda p: {"Head": 1.0} if p.y < -0.155 else {"Spine2": 1.0}, 10))


def boss_blizzard(k):
    M, E, G = 0xb9cad8, 0x3a78b0, 0x60d0ff
    armor(k, (M, E, 0x35495c), 1.08, "metal"); pistons(k, 0xd0dce4, 0x3c5064); core(k, G, 0x3c5064)
    boss_helm(k, M, E, G, d=0x2a4058)
    # gola de pele
    r = [(V((sin(a / 40 * 2 * PI) * 0.155, 0.04 - cos(a / 40 * 2 * PI) * 0.15, 1.50 + 0.025 * sin(a / 40 * PI))), V((sin(a / 40 * 2 * PI), -cos(a / 40 * 2 * PI), 0.45))) for a in range(40)]
    k.tube([p for p, _ in r], 0.042, "cloth", 0xdfe6ea, "Spine2", 10, 0, True)
    fringe(k, [(p + d.normalized() * 0.03, d) for p, d in r] + [(p + V((0, 0, 0.035)), d + V((0, 0, 0.8))) for p, d in r], [0xf2f6f8, 0xd4dee4, 0xb8c8d2], 900, (0.009, 0.06), 0.55, "Spine2")
    # coroa e ombros de cristal
    def crystal(p, d, h, w, bone):
        d = V(d).normalized(); F = Kit.frame(d)
        vs = [V(p) + F @ V((cos(i / 6 * 2 * PI) * w, sin(i / 6 * 2 * PI) * w, 0)) for i in range(6)] + [V(p) + F @ V((cos(i / 6 * 2 * PI) * w * 0.85, sin(i / 6 * 2 * PI) * w * 0.85, h * 0.68)) for i in range(6)] + [V(p) + d * h]
        k.put(vs, [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)], "visor", 0x7cc4ec, bone)
    for i in range(7):
        a = rad(-66 + i * 22)
        crystal((sin(a) * 0.112, 0.01 - cos(a) * 0.115, 1.765), (sin(a) * 0.55, -cos(a) * 0.35, 1), 0.10 + 0.075 * cos(a), 0.017, "Head")
    k.both(lambda s, side: [crystal((s * (0.22 + i * 0.035), 0.0 + (i % 3) * 0.045, 1.50 - i * 0.008), (s * (0.25 + i * 0.14), (i % 3 - 1) * 0.35, 1), 0.2 - i * 0.026, 0.024, side + "Arm") for i in range(5)])
    for s in (1, -1):  # tanques criogênicos
        k.lathe([(0, 0), (0.05, 0.008), (0.07, 0.04), (0.07, 0.34), (0.05, 0.375), (0.02, 0.385), (0.02, 0.41), (0, 0.41)], (s * 0.085, 0.285, 1.12), (0, 0.06, 1), "metal", M, "Spine2", 22)
        k.lathe([(0.071, 0.14), (0.073, 0.145), (0.073, 0.25), (0.071, 0.255)], (s * 0.085, 0.285, 1.12), (0, 0.06, 1), "glow", 0x2f90c8, "Spine2", 22)
    k.box((0, 0.24, 1.3), (0.2, 0.07, 0.24), "metal", 0x3c5064, "Spine2", bev=0.015)


def boss_burner(k):
    M, E, G = 0x4c4c50, 0xd25412, 0xffb020
    armor(k, (M, E, 0x1c1c1e), 1.08, "metal"); gorget(k, M, E, r=0.158, h=0.11); pistons(k); core(k, G)
    # elmo de soldador com fenda larga
    c = V((0, -0.002, 1.672))
    crest(k, M, (0.132, 0.152, 0.142), 0.03, a0=40, mat="metal", w=0.022)
    k.dome(c, (0.132, 0.152, 0.142), lambda a: -40 + 60 * max(0, min(1, (cos(a) - 0.3) / 0.3)), 0.014, "metal", E, "Head", nu=40, nv=12, rim=("metal", 0x1c1c1e))
    G2 = [[c + V((sin(rad(-58 + i * 9)) * 0.142, -cos(rad(-58 + i * 9)) * (0.165 + 0.012 * (1 - j / 9)), -0.125 + j * 0.023)) for i in range(14)] for j in range(10)]
    k.sheet(G2, 0.012, "metal", M, "Head", out=V((0, -1, 0)))
    k.sheet([[c + V((sin(rad(-36 + i * 8)) * 0.152, -cos(rad(-36 + i * 8)) * 0.18, -0.012 + j * 0.017)) for i in range(10)] for j in range(3)], 0.005, "glow", G, "Head", out=V((0, -1, 0)))
    for i in range(5):
        k.box(((i - 2) * 0.021, -0.182 + abs(i - 2) * 0.004, 1.585), (0.009, 0.012, 0.045), "hard", 0x0c0c0e, "Head", bev=0.002)
    for s in (1, -1):  # tanques de combustível
        k.lathe([(0, 0), (0.06, 0.006), (0.092, 0.05), (0.092, 0.36), (0.06, 0.405), (0.024, 0.415), (0.024, 0.45), (0, 0.45)], (s * 0.108, 0.3, 1.09), (0, 0.05, 1), "metal", E, "Spine2", 24, colf=lambda j: 0x1c1c1e if j in (5, 6) else E)
        for h in (0.08, 0.3):
            k.lathe([(0.093, h), (0.098, h + 0.004), (0.098, h + 0.026), (0.093, h + 0.03)], (s * 0.108, 0.3, 1.09), (0, 0.05, 1), "metal", 0x2a2a2c, "Spine2", 24)
        k.lathe([(0.0935, 0.16), (0.095, 0.162), (0.095, 0.2), (0.0935, 0.202)], (s * 0.108, 0.3, 1.09), (0, 0.05, 1), "hard", 0xe0c020, "Spine2", 24)
    k.box((0, 0.24, 1.3), (0.24, 0.07, 0.28), "metal", 0x2a2a2c, "Spine2", bev=0.015)
    k.tube([(-0.1, 0.33, 1.53), (-0.2, 0.26, 1.60), (-0.27, 0.14, 1.52)], 0.018, "hard", BLACK, "Spine2", 10)
    # bocal no antebraço direito
    k.cyl((-0.50, 0.03, 1.33), (-0.80, 0.02, 1.33), 0.03, "metal", 0x5a5c60, "RightForeArm", seg=18)
    k.lathe([(0.03, 0), (0.044, 0.02), (0.044, 0.075), (0.036, 0.08), (0.034, 0.03)], (-0.79, 0.02, 1.33), (-1, 0, 0), "metal", 0x2a2a2c, "RightForeArm", 18)
    k.lathe([(0.032, 0.045), (0, 0.04)], (-0.79, 0.02, 1.33), (-1, 0, 0), "glow", 0xff6a10, "RightForeArm", 16)


# ───────── especiais ─────────
def sapper(k):
    Y, D, O = 0xc99a24, 0x4a4028, 0x6b5a34
    carrier(k, O, D, pouches=2)
    belt(k, D)
    helmet(k, Y, 0x33301e, r=(0.122, 0.146, 0.13), side=-18, back=-26, front=16, rails=False, mount=False)
    # viseira blindada
    c = V((0, -0.004, 1.672))
    k.sheet([[c + V((sin(rad(-56 + i * 8)) * (0.135 + 0.004 * j), -cos(rad(-56 + i * 8)) * (0.172 + 0.004 * j), 0.05 - j * 0.024)) for i in range(15)] for j in range(8)], 0.006, "visor", 0x1c2a22, "Head", out=V((0, -1, 0)))
    k.tube([c + V((sin(rad(-64 + i * 8)) * 0.134, -cos(rad(-64 + i * 8)) * 0.168, 0.058)) for i in range(17)], 0.011, "hard", 0x33301e, "Head", 8, 0)
    k.lathe([(0.02, 0), (0.024, 0.008), (0.024, 0.03), (0.018, 0.034), (0, 0.03)], (0, -0.142, 1.752), (0, -1, 0.1), "hard", BLACK, "Head", 16)
    k.lathe([(0.018, 0.031), (0, 0.033)], (0, -0.142, 1.752), (0, -1, 0.1), "glow", 0xfff2d0, "Head", 14)
    # gola antifragmento e avental
    G = [[V((sin(i / 26 * 2 * PI) * (0.125 + 0.03 * j / 4), 0.025 - cos(i / 26 * 2 * PI) * (0.125 + 0.03 * j / 4), 1.49 + 0.022 * j)) for i in range(26)] for j in range(5)]
    k.sheet(G, 0.015, "cloth", O, "Spine2", closed=True, out=lambda p: p - V((0, 0.025, p.z)))
    G = [[V(((i / 8 - 0.5) * 0.25 * (1 - 0.1 * j / 8), -0.172 - 0.02 * sin(j / 8 * 2) + 0.05 * (i / 4 - 1) ** 2, 1.0 - j * 0.046)) for i in range(9)] for j in range(9)]
    k.sheet(G, 0.012, "cloth", O, lambda p: {"Hips": 0.62, "LeftUpLeg": 0.19 + p.x, "RightUpLeg": 0.19 - p.x}, out=V((0, -1, 0)))
    k.sheet([[p + V((0, -0.0135, 0)) for p in r] for r in G[6:8]], 0.003, "cloth", Y, lambda p: {"Hips": 0.62, "LeftUpLeg": 0.19 + p.x, "RightUpLeg": 0.19 - p.x}, out=V((0, -1, 0)))
    # caixa com minas empilhadas
    k.box((0, 0.285, 1.27), (0.32, 0.13, 0.32), "hard", D, "Spine2", bev=0.018)
    for i in range(3):
        k.lathe([(0, 0), (0.125, 0), (0.135, 0.012), (0.135, 0.03), (0.12, 0.042), (0.05, 0.045), (0.045, 0.054), (0, 0.054)], (0, 0.35, 1.185 + i * 0.066), (0, 0, 1), "metal", 0x4a4e34, "Spine2", 26, colf=lambda j: 0x2c2e20 if j > 4 else 0x565a3a)
    k.lathe([(0.011, 0), (0.011, 0.006), (0, 0.01)], (0, 0.35, 1.372), (0, 0, 1), "glow", 0xff3010, "Spine2", 10)
    k.both(lambda s, _: k.strap([(s * 0.11, 0.2, 1.42), (s * 0.115, 0.1, 1.54), (s * 0.12, -0.02, 1.55), (s * 0.13, -0.12, 1.46), (s * 0.15, -0.14, 1.33)], 0.045, D, "Spine2", off=0.014, th=0.011))
    # alicate e chave no cinto
    k.box((-0.17, -0.1, 0.92), (0.028, 0.016, 0.13), "hard", 0xb02818, "Hips", r=(0, 0.12, 0), bev=0.006)
    k.box((-0.176, -0.1, 0.995), (0.02, 0.012, 0.05), "metal", 0x8a8d90, "Hips", bev=0.003)
    forearm(k, D, Y, arc=95); knee(k, D, RUB, 1.1); shin(k, O, Y)


def shield(k):
    M, E, D = 0x24364e, 0xd4dade, 0x14181e
    carrier(k, M, D, pouches=2); belt(k, D)
    helmet(k, 0x1f2f46, D, r=(0.124, 0.146, 0.132), side=-26, back=-34, front=20, rails=False, mount=False)
    c = V((0, -0.004, 1.672))
    k.sheet([[c + V((sin(rad(-60 + i * 8.6)) * (0.134 + 0.003 * j), -cos(rad(-60 + i * 8.6)) * (0.17 + 0.006 * j), 0.04 - j * 0.023)) for i in range(15)] for j in range(8)], 0.005, "visor", 0x32485a, "Head", out=V((0, -1, 0)))
    k.tube([c + V((sin(rad(-68 + i * 8.5)) * 0.134, -cos(rad(-68 + i * 8.5)) * 0.168, 0.046)) for i in range(17)], 0.01, "hard", D, "Head", 8, 0)
    k.both(lambda s, _: k.lathe([(0.022, 0), (0.024, 0.01), (0, 0.013)], (s * 0.128, -0.03, 1.70), (s, 0, 0), "metal", 0x8a9096, "Head", 14))
    k.sheet([[c + V((sin(a / 24 * 2 * PI) * 0.1265, 0, cos(a / 24 * 2 * PI) * 0.1345)) + V((0, (j - 1) * 0.013 + 0.02, 0)) for a in range(-5, 6)] for j in range(3)], 0.0155, "hard", E, "Head", out=V((0, 0, 1)))
    pauldron(k, 0x2a3e58, E, layers=3); forearm(k, D, E, arc=100); thigh(k, D, 0x38506c); knee(k, D, RUB); shin(k, D, 0x38506c)


def shield_prop(k):
    """escudo solto, preso no jogo à frente do corpo; origem no punho"""
    M, E, D = 0x1e2c40, 0xd4dade, 0x101318
    def S(x, z, dy=0.0):
        return V((x, -0.08 + 0.42 * x * x * 1.6 + dy + 0.03 * (z / 0.55) ** 4, z))
    def grid(x0, x1, z0, z1, n=11, m=11, dy=0.0, r=0.35):
        G = []
        for j in range(m):
            b = j / (m - 1) * 2 - 1
            G.append([S((x0 + x1) / 2 + (x1 - x0) / 2 * a * math.sqrt(1 - r * b * b / 2), (z0 + z1) / 2 + (z1 - z0) / 2 * b * math.sqrt(1 - r * a * a / 2), dy) for a in [i / (n - 1) * 2 - 1 for i in range(n)]])
        return G
    F = V((0, -1, 0))
    G = grid(-0.31, 0.31, -0.62, 0.58, 13, 21, r=0.24)
    # corpo com janela: linhas abaixo e acima, colunas dos lados
    k.sheet(G[:14], 0.014, "hard", M, "Spine2", out=F)
    k.sheet(G[17:], 0.014, "hard", M, "Spine2", out=F)
    k.sheet([r[:4] for r in G[13:18]], 0.014, "hard", M, "Spine2", out=F)
    k.sheet([r[9:] for r in G[13:18]], 0.014, "hard", M, "Spine2", out=F)
    k.sheet([r[3:10] for r in G[13:18]], 0.008, "visor", 0x54707e, "Spine2", out=F)
    w = [G[13][i] for i in range(3, 10)] + [G[j][9] for j in range(14, 17)] + [G[17][i] for i in range(9, 2, -1)] + [G[j][3] for j in range(16, 13, -1)]
    k.tube([p + V((0, -0.013, 0)) for p in w], 0.0095, "metal", D, "Spine2", 6, 0, True)
    e = G[0] + [r[-1] for r in G[1:-1]] + G[-1][::-1] + [r[0] for r in G[1:-1]][::-1]
    k.tube([p + V((0, -0.006, 0)) for p in e], 0.013, "metal", 0x59626c, "Spine2", 8, 0, True)
    k.sheet(grid(-0.25, 0.25, -0.12, 0.02, 11, 5, dy=-0.014, r=0.1), 0.004, "hard", E, "Spine2", out=F)
    k.sheet(grid(-0.25, 0.25, -0.085, -0.015, 11, 4, dy=-0.0185, r=0.1), 0.003, "hard", 0xa81e18, "Spine2", out=F)
    for z in (-0.45, -0.3):
        k.sheet(grid(-0.25, 0.25, z, z + 0.05, 9, 3, dy=-0.012, r=0.2), 0.012, "hard", 0x18222f, "Spine2", out=F)
    for x in (-0.2, 0.2):
        for z in (-0.52, -0.18, 0.09):
            k.lathe([(0.012, 0), (0.011, 0.006), (0, 0.008)], S(x, z, -0.014), (0, -1, 0), "metal", 0x9aa0a6, "Spine2", 10)
    k.tube([(-0.06, -0.06, 0.0), (-0.06, 0.0, 0.0), (0.06, 0.0, 0.0), (0.06, -0.06, 0.0)], 0.012, "hard", D, "Spine2", 8, 3)


def detonator(k):
    S_, D, R = 0xb98a1e, 0x2a2622, 0xa8281a
    # macacão químico com capuz
    k.shell("Tops", [(V((0, 0, 0.95)), V((0, 0, -1)))], 0.012, "cloth", S_, it=5, puff=lambda p: 0.007 * abs(sin(p.x * 42 + p.z * 20)))
    hood(k, S_, D, open_=54, puff=0.006)
    k.face(0.01, 0.01, "hard", 0x1e1d1c, w=66, lo=-46, hi=32, n=20, it=12)
    k.both(lambda s, _: lens(k, s * 0.04, -0.112, 1.672, 0.027, 0xffb020, d=(s * 0.25, -1, 0)))
    filters(k, 0x6a6c5c, r=0.034, y=-0.112)
    # colete de explosivos
    k.wrap((0, 0, 1.12), (0, 0.01, 1.36), (0, -1, 0), 0, 360, 0.012, "cloth", D, "Spine1", keep=torso, off=0.016, nu=32, nv=6, it=7)
    for i in range(12):
        a = i / 12 * 2 * PI + 0.26
        d = V((sin(a), -cos(a), 0))
        co = B.bvh("Tops", torso)[0].ray_cast(V((0, 0, 1.22)) + d * 0.45, -d, 0.449)[0] or V((d.x * 0.19, d.y * 0.15, 1.22))
        r = V((co.x, co.y, 0)) + d * 0.052
        for q in (-0.0235, 0.0235):
            p = r + V((cos(a), sin(a), 0)) * q
            k.cyl(p + V((0, 0, 1.135)), p + V((0, 0, 1.335)), 0.021, "hard", R, "Spine1", seg=14, bev=0.005)
            k.cyl(p + V((0, 0, 1.335)), p + V((0, 0, 1.35)), 0.007, "metal", 0xb09050, "Spine1", seg=8)
    for z in (1.17, 1.30):
        k.wrap((0, 0, z), (0, 0, z + 0.022), (0, -1, 0), 0, 360, 0.006, "cloth", 0x18181a, "Spine1", keep=torso, off=0.088, nu=36, nv=3, it=10)
    for i, (x, h) in enumerate(((-0.1, 0.05), (-0.03, 0.08), (0.05, 0.06), (0.12, 0.04))):
        k.tube([(x, -0.22, 1.35), (x * 0.8 + 0.01, -0.235, 1.35 + h), (0.02, -0.225, 1.42), (0.0, -0.2, 1.40)], 0.0045, "hard", (0x2060c0, 0xd0b020, 0x209040, 0xd8d8d0)[i], "Spine2", 6)
    # temporizador
    k.box((0, -0.262, 1.245), (0.105, 0.03, 0.07), "hard", 0x18181a, "Spine1", bev=0.007)
    k.box((0, -0.279, 1.252), (0.078, 0.004, 0.032), "glow", 0xff2408, "Spine1", bev=0.001)
    k.both(lambda s, _: k.strap([(s * 0.1, -0.2, 1.37), (s * 0.115, -0.1, 1.51), (s * 0.11, 0.06, 1.56), (s * 0.1, 0.2, 1.38)], 0.05, D, "Spine2", off=0.02, th=0.012))
    k.box((0, 0.27, 1.38), (0.2, 0.08, 0.13), "hard", 0x3a3c34, "Spine2", bev=0.012)
    k.cyl((0.075, 0.27, 1.44), (0.085, 0.29, 1.74), 0.005, "hard", BLACK, "Spine2", r1=0.002, seg=6)
    k.lathe([(0.009, 0), (0.009, 0.01), (0, 0.016)], (0.085, 0.29, 1.74), (0, 0, 1), "glow", 0xff2408, "Spine2", 8)
    belt(k, D, off=0.02); knee(k, D, RUB)


def ghost(k):
    W, L, G_ = 0xe4ebef, 0xb7c5cf, 0x8898a4
    H = hood(k, W, 0xc8d2d8, open_=50, puff=0.012)
    rim = [(p, V((p.x, -0.75, (p.z - 1.65) * 1.4))) for p in H[0]]
    fringe(k, rim, [0xf0f4f4, 0xcfd6d6, 0xa8a094, 0x8c8478], 620, (0.007, 0.055), 0.45, lambda p: {"Head": 1.0} if p.z > 1.58 else {"Head": 0.5, "Spine2": 0.5})
    # poncho assimétrico, com tiras
    G, w = cloak(k, W, zlo=0.8, wide=0.75, arc=128, colf=lambda u, v: L if int(u * 11 + v * 5) % 4 == 0 else W, wave=0.024)
    pts = [(p, V((p.x, p.y, 0)).normalized() * 0.35 + V((0, 0, -1))) for r in G[4:] for p in r]
    fringe(k, pts, [W, L, 0xd4dde2, G_], 230, (0.024, 0.12), 0.3, w)
    k.face(0.009, 0.009, "hard", 0xd2dbe0, w=68, lo=-44, hi=32, n=24, it=12, sculpt=lambda a, e: 0.014 * g(a, 0, 10) * g(e, -8, 18) - 0.008 * g(e, 13, 7), colf=lambda a, e: 0x10181e if abs(e - 13) < 7 and abs(a) < 52 else 0x9aa8b0 if e < -28 else 0xd2dbe0)
    k.sheet([[V((sin(rad(-42 + i * 8.4)) * 0.112, -0.012 - cos(rad(-42 + i * 8.4)) * 0.123, 1.664 + j * 0.009)) for i in range(11)] for j in range(2)], 0.004, "glow", 0x40c0ff, "Head", out=V((0, -1, 0)))
    carrier(k, 0xa9b6bf, 0x7c8b96, pouches=3, plate=False); belt(k, 0x7c8b96)
    forearm(k, 0xc4ced4, 0x5c6c78, arc=95); knee(k, 0xb4c0c8, 0x7c8b96); shin(k, 0xc4ced4, 0x5c6c78, th=0.013)
    collar(k, 0xb8c4cc, r=0.112, z=1.488, h=0.06, folds=2)


def pyro(k):
    O, D, S_ = 0xb0521a, 0x24211f, 0xd8d0a0
    def coat(p):
        for z in (1.02, 1.19):
            if abs(p.z - z) < 0.02 and abs(p.x) < 0.21: return S_
        return O if abs(p.x) < 0.42 else 0x8a3f14
    k.shell("Tops", [(V((0, 0, 0.93)), V((0, 0, -1))), (V((0.68, 0, 0)), V((1, 0, 0))), (V((-0.68, 0, 0)), V((-1, 0, 0)))], 0.017, "cloth", O, it=5, colf=coat, puff=lambda p: 0.005 * abs(sin(p.x * 40 + p.z * 15)))
    k.both(lambda s, side: k.wrap((s * 0.60, 0.066, 1.408), (s * 0.64, 0.064, 1.408), (0, 0, 1), 0, 360, 0.005, "cloth", S_, side + "ForeArm", src="Tops", off=0.022, nu=20, nv=3))
    collar(k, 0x8a3f14, r=0.122, z=1.485, h=0.075, folds=2)
    helmet(k, 0x2c2a28, O, r=(0.124, 0.148, 0.134), side=-22, back=-30, front=18, rails=False, mount=False)
    crest(k, O, (0.124, 0.148, 0.134), 0.026)
    brim = []
    for j in range(4):  # aba de bombeiro, longa na nuca
        brim.append([V((sin(a) * (0.126 + j * 0.013), -0.004 - cos(a) * (0.148 + j * (0.013 + 0.022 * max(0, -cos(a)))), 1.672 - 0.05 + 0.092 * max(0, cos(a)) ** 1.4 - j * (0.004 + 0.018 * max(0, -cos(a))))) for a in [i / 36 * 2 * PI for i in range(36)]])
    k.sheet(brim, 0.007, "hard", 0x2c2a28, "Head", closed=True, out=V((0, 0, 1)))
    k.face(0.011, 0.011, "hard", D, w=68, lo=-48, hi=30, n=22, it=12)
    k.both(lambda s, _: lens(k, s * 0.041, -0.114, 1.672, 0.026, 0xff7a10, ring=0x4a4642, d=(s * 0.25, -1, 0)))
    filters(k, O, r=0.035, y=-0.114)
    # cilindros, válvulas e mangueira
    for s in (1, -1):
        k.lathe([(0, 0), (0.05, 0.005), (0.074, 0.04), (0.074, 0.33), (0.05, 0.37), (0.02, 0.38), (0.02, 0.405), (0, 0.405)], (s * 0.088, 0.285, 1.09), (0, 0.04, 1), "metal", 0xb8301a if s > 0 else O, "Spine2", 24)
        for h in (0.07, 0.27):
            k.lathe([(0.075, h), (0.08, h + 0.004), (0.08, h + 0.024), (0.075, h + 0.028)], (s * 0.088, 0.285, 1.09), (0, 0.04, 1), "hard", D, "Spine2", 24)
        k.tube([(s * 0.088 + cos(a / 12 * 2 * PI) * 0.024, 0.30 + sin(a / 12 * 2 * PI) * 0.024, 1.515) for a in range(12)], 0.0055, "metal", 0xc8b040, "Spine2", 6, 0, True)
    k.box((0, 0.235, 1.28), (0.2, 0.06, 0.25), "hard", D, "Spine2", bev=0.012)
    k.lathe([(0.026, 0), (0.028, 0.012), (0.024, 0.014)], (0, 0.355, 1.36), (0, 1, 0), "metal", 0xc8b040, "Spine2", 18)
    k.lathe([(0.024, 0.01), (0, 0.011)], (0, 0.355, 1.36), (0, 1, 0), "hard", 0xe8e4d8, "Spine2", 18)
    k.tube([(-0.088, 0.30, 1.50), (-0.2, 0.28, 1.50), (-0.24, 0.12, 1.36), (-0.2, -0.05, 1.18), (-0.13, -0.17, 1.13)], 0.014, "hard", BLACK, "Spine2", 10)
    # garrafas no peito
    for i in range(3):
        c, n = k.spot((i - 1) * 0.075, 1.27)
        q = c + n * 0.052
        k.lathe([(0, -0.06), (0.024, -0.058), (0.026, -0.045), (0.026, 0.01), (0.011, 0.038), (0.010, 0.062), (0, 0.062)], q, (0, 0, 1), "visor", 0x3c5a1c, "Spine2", 16)
        k.cyl(q + V((0, 0, 0.058)), q + V((0.008, -0.006, 0.098)), 0.0095, "cloth", 0xd8ccb0, "Spine2", r1=0.005, seg=8)
    k.wrap((0, 0, 1.225), (0, 0, 1.262), (0, -1, 0), -34, 34, 0.008, "cloth", D, "Spine2", keep=torso, off=0.066, nu=12, nv=3, it=10)
    k.both(lambda s, _: k.strap([(s * 0.12, -0.17, 1.24), (s * 0.115, -0.13, 1.45), (s * 0.115, 0.0, 1.56), (s * 0.1, 0.19, 1.42)], 0.045, D, "Spine2", off=0.024, th=0.011))
    belt(k, D, off=0.026); knee(k, D, RUB, 1.1); shin(k, D, O)


# ───────── robôs (sem esqueleto; articulados no jogo). Frente em -y, origem no centro ─────────
def drone_body(k):
    M, E, D = 0x3a4048, 0xd07818, 0x16181b
    b = "Hips"
    k.dome((0, 0, 0), (0.17, 0.24, 0.085), lambda a: -8, 0.012, "metal", M, b, nu=32, nv=9, shape=lambda a, e: 0.05 * g(sin(a), 0, 0.18) * (cos(a) > 0))
    k.lathe([(0.165, 0.0), (0.15, 0.03), (0.09, 0.055), (0, 0.06)], (0, 0, -0.004), (0, 0, -1), "metal", D, b, 28, sx=1.0)
    k.box((0, 0.02, 0.085), (0.11, 0.2, 0.03), "hard", D, b, bev=0.012)
    k.box((0, 0.06, 0.103), (0.075, 0.09, 0.012), "hard", E, b, bev=0.005)
    # olho com canhão
    k.lathe([(0.03, 0), (0.075, 0.012), (0.082, 0.05), (0.07, 0.075), (0.056, 0.078), (0.052, 0.05)], (0, -0.212, -0.012), (0, -1, -0.12), "metal", M, b, 26)
    k.lathe([(0.053, 0.056), (0.035, 0.066), (0, 0.07)], (0, -0.212, -0.012), (0, -1, -0.12), "glow", 0xff3018, b, 22)
    k.box((0, -0.12, -0.085), (0.07, 0.17, 0.05), "metal", D, b, bev=0.01)
    k.both(lambda s, _: k.cyl((s * 0.018, -0.18, -0.09), (s * 0.018, -0.36, -0.095), 0.0105, "metal", 0x50555b, b, seg=12))
    k.both(lambda s, _: k.cyl((s * 0.018, -0.35, -0.095), (s * 0.018, -0.385, -0.096), 0.0155, "metal", D, b, seg=12))
    # braços e dutos dos rotores
    for sx in (1, -1):
        for sy in (1, -1):
            c = V((sx * 0.34, sy * 0.27, 0.035))
            k.tube([(sx * 0.12, sy * 0.1, 0.02), (sx * 0.2, sy * 0.17, 0.045), c + V((-sx * 0.05, -sy * 0.04, 0.0))], 0.021, "metal", D, b, 10)
            k.lathe([(0.165, -0.03), (0.182, -0.022), (0.186, 0.012), (0.178, 0.026), (0.168, 0.022), (0.163, -0.022), (0.165, -0.03)], c, (0, 0, 1), "metal", M, b, 32, colf=lambda j: E if j == 2 and sy < 0 else M)
            for a in range(3):
                t = a / 3 * PI + 0.4
                d = V((cos(t), sin(t), 0)) * 0.165
                k.cyl(c - d + V((0, 0, -0.018)), c + d + V((0, 0, -0.018)), 0.0055, "metal", D, b, seg=6)
            k.lathe([(0.03, -0.028), (0.032, 0.0), (0.024, 0.014), (0, 0.016)], c, (0, 0, 1), "metal", 0x6a6f75, b, 18)
            k.lathe([(0.01, 0), (0.01, 0.006), (0, 0.009)], c + V((sx * 0.13, sy * 0.13, 0.012)), (sx, sy, 0.3), "glow", 0xff3018 if sy < 0 else 0x30ff70, b, 10)
    k.both(lambda s, _: k.tube([(s * 0.09, -0.08, -0.05), (s * 0.13, -0.09, -0.14), (s * 0.13, 0.12, -0.14), (s * 0.09, 0.1, -0.05)], 0.008, "metal", D, b, 8))
    k.cyl((0.05, 0.14, 0.08), (0.06, 0.2, 0.3), 0.004, "hard", BLACK, b, r1=0.002, seg=6)


def drone_rotor(k):
    for i in range(3):
        a = i / 3 * 2 * PI
        F = Matrix.Rotation(a, 3, "Z")
        G = [[F @ V((0.018 + j * 0.0165, (q - 1) * (0.021 - 0.0006 * j) + 0.004 * j * 0.3, 0.012 + (q - 1) * 0.0055)) for q in range(3)] for j in range(9)]
        k.sheet(G, 0.003, "hard", 0x101214, "Hips", out=V((0, 0, 1)))


def dog_body(k):
    M, E, D = 0x4a5058, 0xd8a018, 0x17191c
    b = "Hips"
    # tronco: blocos chanfrados afunilando
    k.box((0, 0.02, 0.0), (0.26, 0.62, 0.17), "metal", M, b, bev=0.045, seg=3)
    k.box((0, -0.05, 0.085), (0.2, 0.42, 0.05), "metal", D, b, bev=0.018)
    k.box((0, 0.02, -0.095), (0.17, 0.5, 0.05), "hard", D, b, bev=0.018)
    k.both(lambda s, _: [k.box((s * 0.132, -0.1 + i * 0.11, 0.01), (0.012, 0.085, 0.085), "hard", 0x2a2d31, b, bev=0.005) for i in range(3)])
    k.both(lambda s, _: k.box((s * 0.13, 0.03, 0.07), (0.014, 0.46, 0.016), "hard", E, b, bev=0.004))
    # quadris e ombros: juntas
    for sy in (-0.24, 0.26):
        k.both(lambda s, _: k.lathe([(0.072, -0.02), (0.078, 0.0), (0.078, 0.045), (0.06, 0.06), (0.03, 0.064), (0, 0.064)], (s * 0.125, sy, -0.01), (s, 0, 0), "metal", D, b, 24))
        k.both(lambda s, _: k.lathe([(0.04, 0.06), (0.042, 0.066), (0.03, 0.072), (0, 0.072)], (s * 0.125, sy, -0.01), (s, 0, 0), "hard", E, b, 20))
    # pescoço, cabeça e mandíbula
    k.tube([(0, -0.26, 0.05), (0, -0.33, 0.12), (0, -0.37, 0.15)], 0.052, "hard", D, b, 14)
    k.box((0, -0.45, 0.17), (0.16, 0.24, 0.12), "metal", M, b, r=(0.12, 0, 0), bev=0.034, seg=3)
    k.box((0, -0.59, 0.145), (0.11, 0.12, 0.075), "metal", M, b, r=(0.12, 0, 0), bev=0.022, seg=3)
    k.box((0, -0.54, 0.088), (0.1, 0.18, 0.032), "metal", D, b, r=(-0.12, 0, 0), bev=0.01)
    for i in range(5):
        k.both(lambda s, _: k.lathe([(0.008, 0), (0.005, 0.016), (0, 0.03)], (s * 0.042, -0.645 + i * 0.026, 0.112), (0, 0, -1), "metal", 0xc8ccd0, b, 8))
        k.both(lambda s, _: k.lathe([(0.007, 0), (0.004, 0.014), (0, 0.024)], (s * 0.036, -0.63 + i * 0.026, 0.1), (0, 0, 1), "metal", 0xa8acb0, b, 8))
    k.both(lambda s, _: k.box((s * 0.045, -0.572, 0.199), (0.05, 0.012, 0.016), "glow", 0xff2a10, b, r=(0.1, s * 0.25, s * 0.35), bev=0.003))
    k.both(lambda s, _: k.box((s * 0.066, -0.38, 0.245), (0.028, 0.075, 0.07), "metal", E, b, r=(0.7, 0, 0), bev=0.008, taper=0.35))
    # mochila de bateria e antena
    k.box((0, 0.13, 0.118), (0.17, 0.22, 0.055), "hard", 0x2a2d31, b, bev=0.014)
    for i in range(3):
        k.box((0, 0.07 + i * 0.055, 0.149), (0.11, 0.018, 0.006), "glow", 0xffa020, b, bev=0.002)
    k.tube([(0, 0.32, 0.04), (0, 0.42, 0.1), (0, 0.46, 0.22)], 0.011, "hard", D, b, 8)
    k.lathe([(0.013, 0), (0.013, 0.02), (0, 0.03)], (0, 0.46, 0.21), (0, 0.1, 1), "glow", 0xff2a10, b, 10)


def dog_thigh(k):  # origem na junta do quadril, comprimento 0.26 para baixo
    M, D = 0x4a5058, 0x17191c
    k.box((0, 0, -0.12), (0.062, 0.095, 0.26), "metal", M, "Hips", bev=0.022, taper=1.25, seg=3)
    k.box((0.033, 0, -0.1), (0.012, 0.05, 0.14), "hard", 0xd8a018, "Hips", bev=0.005)
    k.cyl((0, 0.052, -0.03), (0, 0.045, -0.2), 0.013, "metal", 0x8a9096, "Hips", seg=12)
    k.lathe([(0.04, -0.038), (0.044, -0.03), (0.044, 0.03), (0.04, 0.038), (0, 0.04)], (0, 0, -0.26), (1, 0, 0), "metal", D, "Hips", 20)
    k.lathe([(0, -0.04), (0.04, -0.038)], (0, 0, -0.26), (1, 0, 0), "metal", D, "Hips", 20)


def dog_shin(k):  # origem no joelho, comprimento 0.29
    D = 0x17191c
    k.box((0, 0, -0.13), (0.04, 0.052, 0.25), "metal", 0x2c3035, "Hips", bev=0.014, taper=1.3, seg=3)
    k.cyl((0, 0.034, -0.03), (0, 0.022, -0.17), 0.009, "metal", 0x8a9096, "Hips", seg=10)
    k.box((0, -0.012, -0.262), (0.056, 0.085, 0.045), "hard", D, "Hips", bev=0.016, seg=3)
    for i in (-1, 0, 1):
        k.box((i * 0.019, -0.062, -0.272), (0.013, 0.04, 0.02), "metal", 0xb0b4b8, "Hips", bev=0.005)


BASE = ("Body", "Masks", "Tops", "Bottoms", "Shoes", "Gloves")
DEFS = [grunt, grunt_a, grunt_b, grunt_c, rusher, marksman, heavy, boss_juggernaut, boss_ram, boss_stoker, boss_blizzard, boss_burner,
        sapper, shield, shield_prop, detonator, ghost, pyro, drone_body, drone_rotor, dog_body, dog_thigh, dog_shin]
LOOSE = {"shield_prop", "drone_body", "drone_rotor", "dog_body", "dog_thigh", "dog_shin"}

made = []
for f in DEFS:
    if ONLY and f.__name__ not in ONLY:
        continue
    k = Kit(B, f.__name__)
    f(k)
    ob = k.finish(() if f.__name__ in LOOSE else BASE + (("Hats",) if f.__name__ in ("grunt", "grunt_a") else ()))
    made.append(ob)

for o in list(bpy.data.objects):
    if o not in made:
        bpy.data.objects.remove(o)
# esqueleto só com os nomes dos ossos: o jogo religa as peças ao esqueleto do soldado
arm = bpy.data.objects.new("rig", bpy.data.armatures.new("rig"))
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
for n, p in P.items():
    if n.startswith("_") or "End" in n:
        continue
    b = arm.data.edit_bones.new(n)
    b.head, b.tail = p, p + V((0, 0, 0.05))
bpy.ops.object.mode_set(mode="OBJECT")
for o in made:
    if o.name in LOOSE:
        o.vertex_groups.clear()
        continue
    o.parent = arm
    o.modifiers.new("rig", "ARMATURE").object = arm
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_animations=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False)


def compact(path):
    """normais e pesos em 8 bits: metade do tamanho sem diferença visível (KHR_mesh_quantization)"""
    import json, struct
    import numpy as np
    raw = open(path, "rb").read()
    n = struct.unpack("<I", raw[12:16])[0]
    j, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
    T = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    W = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    out, views = bytearray(), []

    def load(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(blob, T[a["componentType"]], a["count"] * W[a["type"]], o).reshape(a["count"], -1)

    def store(i, arr, ct=None, norm=None, stride=None):
        while len(out) % 4:
            out.append(0)
        v = {"buffer": 0, "byteOffset": len(out), "byteLength": arr.nbytes}
        if stride:
            v["byteStride"] = stride
        out.extend(arr.tobytes())
        a = j["accessors"][i]
        a["bufferView"] = len(views)
        a.pop("byteOffset", None)
        views.append(v)
        if ct:
            a["componentType"] = ct
        if norm:
            a["normalized"] = True

    kind = {}
    for m in j["meshes"]:
        for p in m["primitives"]:
            p["attributes"].pop("TEXCOORD_0", None)  # o jogo calcula as coordenadas do tecido
            for k_, i in p["attributes"].items():
                kind[i] = k_
            kind[p["indices"]] = "INDEX"
    for s_ in j.get("skins", []):
        kind[s_["inverseBindMatrices"]] = "MAT"
    ids = sorted(kind)
    for i in ids:
        a = load(i)
        if kind[i] == "NORMAL":
            q = np.zeros((len(a), 4), np.int8)
            q[:, :3] = np.round(a * 127)
            store(i, q, 5120, True, 4)
        elif kind[i] == "WEIGHTS_0":
            q = np.round(a * 255).astype(int)
            q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1)
            store(i, q.astype(np.uint8), 5121, True)
        else:
            store(i, a)
    new = {o: k_ for k_, o in enumerate(ids)}
    j["accessors"] = [j["accessors"][i] for i in ids]
    for m in j["meshes"]:
        for p in m["primitives"]:
            p["attributes"] = {k_: new[i] for k_, i in p["attributes"].items()}
            p["indices"] = new[p["indices"]]
    for s_ in j.get("skins", []):
        s_["inverseBindMatrices"] = new[s_["inverseBindMatrices"]]
    while len(out) % 4:
        out.append(0)
    j["bufferViews"], j["buffers"] = views, [{"byteLength": len(out)}]
    j["extensionsUsed"] = j["extensionsRequired"] = ["KHR_mesh_quantization"]
    t = json.dumps(j, separators=(",", ":")).encode()
    t += b" " * (-len(t) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 28 + len(t) + len(out)) + struct.pack("<I4s", len(t), b"JSON") + t + struct.pack("<I4s", len(out), b"BIN\0") + out)


compact(OUT)
print("OK", OUT, os.path.getsize(OUT))
