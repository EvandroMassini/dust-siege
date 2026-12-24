# Oficina de modelagem dos inimigos (usada por build_enemies.py, dentro do Blender).
# Tudo é modelado em metros sobre a pose de descanso (T) do soldado: x = esquerda dele, -y = frente, z = cima.
# As peças são projetadas na superfície do corpo, presas aos ossos e recebem sombra de contato e desgaste por vértice.
import bpy, bmesh, math, random, re
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

V = Vector
PI = math.pi


def lin(h):
    return tuple((lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)(((h >> s) & 255) / 255) for s in (16, 8, 0))


class Body:
    """Corpo do soldado: superfícies para projetar peças e pesos para o que dobra junto com ele."""

    def __init__(self, path):
        bpy.ops.import_scene.gltf(filepath=path)
        self.arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
        self.arm.data.pose_position = "REST"
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        self.bone = {re.sub(r"_\d+$", "", b.name).replace("mixamorig:", ""): b.name for b in self.arm.data.bones}
        self.pos = {k: self.arm.matrix_world @ self.arm.data.bones[n].head_local for k, n in self.bone.items()}
        back = {n: k for k, n in self.bone.items()}
        self.mesh = {}
        for o in bpy.data.objects:
            if o.type != "MESH" or not o.vertex_groups:
                continue
            ev = o.evaluated_get(dg)
            me = ev.to_mesh()
            vs = [ev.matrix_world @ v.co for v in me.vertices]
            me.calc_loop_triangles()
            ts = [tuple(t.vertices) for t in me.loop_triangles]
            ws = [{back[o.vertex_groups[g.group].name]: g.weight for g in v.groups if g.weight > 0.001} for v in o.data.vertices]
            self.mesh[o.data.name.split("_")[0]] = (vs, ts, ws)
        self.tree = {}

    def bvh(self, names, keep=None):
        k = (names, keep.__name__ if keep else "")
        if k not in self.tree:
            vs, ts, ws = [], [], []
            for n in names.split("+"):
                a, b, c = self.mesh[n]
                o = len(vs)
                vs += a
                ws += c
                ts += [tuple(i + o for i in t) for t in b if not keep or keep(sum((a[i] for i in t), V()) / 3)]
            self.tree[k] = (BVHTree.FromPolygons(vs, ts), vs, ts, ws)
        return self.tree[k]

    def weights(self, p, names="Tops+Bottoms"):
        t, vs, ts, ws = self.bvh(names)
        co, _, i, _ = t.find_nearest(p)
        tri = ts[i]
        d = [1 / (1e-4 + (vs[k] - co).length) for k in tri]
        out = {}
        for k, x in zip(tri, d):
            for b, w in ws[k].items():
                out[b] = out.get(b, 0) + w * x / sum(d)
        return out


def torso(c):
    return abs(c.x) < 0.205


def leg_l(c):
    return c.x > 0.004


def leg_r(c):
    return c.x < -0.004


class Kit:
    def __init__(self, body, name):
        self.b, self.name = body, name
        self.v, self.f, self.w = [], [], []
        self.fm, self.fc = [], []
        self.rnd = random.Random(name)

    # ── base ──
    def put(self, vs, fs, mat, col, w, fcol=None):
        """w: nome do osso, 'soft' (acompanha o corpo) ou função(ponto) -> pesos"""
        o = len(self.v)
        self.v += [V(p) for p in vs]
        for p in vs:
            self.w.append({w: 1.0} if isinstance(w, str) and w != "soft" else self.b.weights(V(p)) if w == "soft" else w(V(p)))
        base = lin(col)
        for i, f in enumerate(fs):
            self.f.append(tuple(k + o for k in f))
            self.fm.append(mat)
            self.fc.append(lin(fcol(i)) if fcol else base)

    def bm(self, bm, mat, col, w, m=None):
        if m:
            bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
        bm.verts.index_update()
        self.put([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], mat, col, w)
        bm.free()

    @staticmethod
    def frame(z, up=V((0, 0, 1))):
        z = V(z).normalized()
        if abs(z.dot(up)) > 0.98:
            up = V((0, 1, 0))
        x = up.cross(z).normalized()
        return Matrix((x, z.cross(x), z)).transposed()

    def box(self, c, s, mat, col, w, r=(0, 0, 0), bev=0.008, taper=1.0, rot=None, seg=2):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            k = taper if v.co.z > 0 else 1
            v.co = V((v.co.x * s[0] * k, v.co.y * s[1] * (1 + (k - 1) * 0.5), v.co.z * s[2]))
        bev = min(bev, min(s) * 0.45)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=seg, affect="EDGES", profile=0.6)
        R = rot.to_4x4() if rot else (Matrix.Rotation(r[2], 4, "Z") @ Matrix.Rotation(r[1], 4, "Y") @ Matrix.Rotation(r[0], 4, "X"))
        self.bm(bm, mat, col, w, Matrix.Translation(c) @ R)

    def cyl(self, p0, p1, r0, mat, col, w, r1=None, seg=16, bev=0.004):
        p0, p1 = V(p0), V(p1)
        r1 = r0 if r1 is None else r1
        L = (p1 - p0).length
        b0, b1 = min(bev, r0 * 0.5), min(bev, r1 * 0.5)
        pr = [(0, 0), (r0 - b0, 0), (r0, b0), (r1, L - b1), (r1 - b1, L), (0, L)]
        self.lathe(pr, p0, p1 - p0, mat, col, w, seg)

    def lathe(self, prof, c, axis, mat, col, w, seg=20, sx=1.0, colf=None):
        R = self.frame(axis)
        vs, fs, cs = [], [], []
        ring = []
        for r, h in prof:
            if r < 1e-5:
                ring.append([len(vs)] * seg)
                vs.append(V(c) + R @ V((0, 0, h)))
            else:
                ring.append(list(range(len(vs), len(vs) + seg)))
                vs += [V(c) + R @ V((math.cos(i / seg * 2 * PI) * r * sx, math.sin(i / seg * 2 * PI) * r, h)) for i in range(seg)]
        for j in range(len(prof) - 1):
            for i in range(seg):
                q = [ring[j][i], ring[j][(i + 1) % seg], ring[j + 1][(i + 1) % seg], ring[j + 1][i]]
                q = list(dict.fromkeys(q))
                if len(q) > 2:
                    fs.append(q)
                    cs.append(colf(j) if colf else col)
        self.put(vs, fs, mat, col, w, lambda i: cs[i])

    def tube(self, pts, r, mat, col, w, seg=8, smooth=4, closed=False):
        pts = [V(p) for p in pts]
        n = len(pts)
        if smooth:
            out = []
            for i in range(n if closed else n - 1):
                g = lambda k: pts[k % n] if closed else pts[max(0, min(n - 1, k))]
                a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
                for s in range(smooth):
                    t = s / smooth
                    out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
            if not closed:
                out.append(pts[-1])
            pts = out
        n = len(pts)
        vs, fs = [], []
        up = V((0, 0, 1))
        for i, p in enumerate(pts):
            d = (pts[(i + 1) % n] if closed or i < n - 1 else p) - (pts[i - 1] if closed or i else p)
            if d.length < 1e-6:
                d = up
            d.normalize()
            x = d.cross(up if abs(d.dot(up)) < 0.95 else V((0, 1, 0))).normalized()
            y = d.cross(x)
            vs += [p + (x * math.cos(k / seg * 2 * PI) + y * math.sin(k / seg * 2 * PI)) * r for k in range(seg)]
        for i in range(n if closed else n - 1):
            for k in range(seg):
                a, b = i * seg, ((i + 1) % n) * seg
                fs.append((a + k, a + (k + 1) % seg, b + (k + 1) % seg, b + k))
        if not closed:
            fs += [tuple(range(seg))[::-1], tuple((n - 1) * seg + k for k in range(seg))]
        self.put(vs, fs, mat, col, w)

    # ── chapa a partir de uma grade de pontos: espessura para fora e borda arredondada ──
    def sheet(self, P, th, mat, col, w, closed=False, out=None, colf=None):
        nv, nu = len(P), len(P[0])
        N = [[None] * nu for _ in range(nv)]
        cen = sum((p for r in P for p in r), V()) / (nu * nv)
        for j in range(nv):
            for i in range(nu):
                a = P[j][(i + 1) % nu] if closed else P[j][min(nu - 1, i + 1)]
                b = P[j][i - 1] if closed or i else P[j][0]
                c, d = P[min(nv - 1, j + 1)][i], P[max(0, j - 1)][i]
                n = (a - b).cross(c - d)
                N[j][i] = n.normalized() if n.length > 1e-9 else V((0, 0, 1))
        ref = sum(((N[j][i]).dot(out(P[j][i]) if callable(out) else out if out else P[j][i] - cen) for j in range(nv) for i in range(nu)))
        s = 1 if ref >= 0 else -1
        vs, fs, cs = [], [], []
        ix = lambda j, i, l: (j * nu + (i % nu)) + l * nu * nv
        for l in range(2):
            for j in range(nv):
                for i in range(nu):
                    edge = j in (0, nv - 1) or (not closed and i in (0, nu - 1))
                    vs.append(P[j][i] + N[j][i] * s * (0 if l == 0 else th * (0.45 if edge else 1)))
        for j in range(nv - 1):
            for i in range(nu if closed else nu - 1):
                c = colf(i / max(1, nu - 1), j / (nv - 1)) if colf else col
                q = (ix(j, i, 1), ix(j, i + 1, 1), ix(j + 1, i + 1, 1), ix(j + 1, i, 1))
                fs.append(q if s > 0 else q[::-1])
                cs.append(c)
                q = (ix(j, i, 0), ix(j + 1, i, 0), ix(j + 1, i + 1, 0), ix(j, i + 1, 0))
                fs.append(q if s > 0 else q[::-1])
                cs.append(c)
        def rim(a, b):
            q = (ix(*a, 0), ix(*b, 0), ix(*b, 1), ix(*a, 1))
            fs.append(q if s > 0 else q[::-1])
            cs.append(col)
        for i in range(nu if closed else nu - 1):
            rim((0, i), (0, i + 1))
            rim((nv - 1, i + 1), (nv - 1, i))
        if not closed:
            for j in range(nv - 1):
                rim((j + 1, 0), (j, 0))
                rim((j, nu - 1), (j + 1, nu - 1))
        self.put(vs, fs, mat, col, w, lambda i: cs[i])

    @staticmethod
    def _fill(g, it, closed=False):
        """preenche falhas da projeção e alisa a grade de distâncias"""
        nv, nu = len(g), len(g[0])
        good = [x for r in g for x in r if x is not None]
        if not good:
            raise ValueError("nenhum ponto projetado")
        mean = sum(good) / len(good)
        hole = [[x is None for x in r] for r in g]
        g = [[mean if x is None else x for x in r] for r in g]
        for k in range(it + 12):
            h = [r[:] for r in g]
            for j in range(nv):
                for i in range(nu):
                    if k >= it and not hole[j][i]:
                        continue
                    nb = []
                    for dj, di in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                        a, b = j + dj, i + di
                        if closed:
                            b %= nu
                        if 0 <= a < nv and 0 <= b < nu:
                            nb.append(g[a][b])
                    h[j][i] = g[j][i] * 0.4 + sum(nb) / len(nb) * 0.6
            g = h
        return g

    def plate(self, c, d, w, h, th, mat, col, bone, src="Tops", keep=None, off=0.004, rnd=0.7, up=(0, 0, 1), n=9, it=5, sculpt=None, trim=None, colf=None):
        """placa moldada: projeta um retângulo arredondado na direção d sobre o corpo"""
        d = V(d).normalized()
        u = V(up)
        x = u.cross(-d).normalized()
        u = (-d).cross(x).normalized()
        t = self.b.bvh(src, keep)[0]
        uv, g = [], []
        for j in range(n):
            ru, rg = [], []
            for i in range(n):
                a, b = i / (n - 1) * 2 - 1, j / (n - 1) * 2 - 1
                X, Y = a * math.sqrt(1 - rnd * b * b / 2), b * math.sqrt(1 - rnd * a * a / 2)
                if trim:
                    X *= trim(Y)
                p = V(c) + x * X * w / 2 + u * Y * h / 2 - d * 0.4
                co, _, _, L = t.ray_cast(p, d, 0.75)
                ru.append((p, a, b))
                rg.append(L)
            uv.append(ru)
            g.append(rg)
        g = self._fill(g, it)
        P = [[uv[j][i][0] + d * (g[j][i] - off - (sculpt(uv[j][i][1], uv[j][i][2]) if sculpt else 0)) for i in range(n)] for j in range(n)]
        self.sheet(P, th, mat, col, bone, out=-d, colf=colf)
        return P

    def wrap(self, p0, p1, front, a0, a1, th, mat, col, bone, src="Tops", keep=None, off=0.004, nu=14, nv=7, it=4, shape=None, colf=None, rad=None):
        """faixa ou guarda em volta de um eixo (membro ou tronco), entre os ângulos a0 e a1 (graus, 0 = front)"""
        p0, p1 = V(p0), V(p1)
        ax = (p1 - p0).normalized()
        f = V(front)
        f = (f - ax * f.dot(ax)).normalized()
        s = ax.cross(f)
        closed = a1 - a0 >= 359
        if not keep and "Bottoms" in src:  # cada perna por si: o raio não pode parar na outra
            keep = leg_l if p0.x > 0 else leg_r
        t = self.b.bvh(src, keep)[0]
        g, D = [], []
        for j in range(nv):
            r, q = [], []
            for i in range(nu):
                a = math.radians(a0 + (a1 - a0) * (i / nu if closed else i / (nu - 1)))
                d = f * math.cos(a) + s * math.sin(a)
                o = p0.lerp(p1, j / (nv - 1))
                if rad:
                    r.append(rad(j / (nv - 1), a))
                else:
                    L = t.ray_cast(o + d * 0.45, -d, 0.449)[3]
                    r.append(None if L is None else 0.45 - L)
                q.append((o, d))
            g.append(r)
            D.append(q)
        g = self._fill(g, it, closed)
        P = []
        for j in range(nv):
            P.append([])
            for i in range(nu):
                k = (i / nu if closed else i / (nu - 1)) * 2 - 1
                e = shape(k, j / (nv - 1)) if shape else 0
                P[j].append(D[j][i][0] + D[j][i][1] * (g[j][i] + off + e))
        self.sheet(P, th, mat, col, bone, closed=closed, out=lambda p: p - (p0 + ax * (p - p0).dot(ax)), colf=colf)
        return P

    def dome(self, c, r, low, th, mat, col, bone, nu=28, nv=9, shape=None, colf=None, rim=None):
        """casco: elipsoide com borda inferior variável. low(a) = altura do corte em graus; a=0 é a frente"""
        P = []
        for j in range(nv):
            P.append([])
            for i in range(nu):
                a = i / nu * 2 * PI
                e = math.radians(low(a)) + (PI / 2 * 0.985 - math.radians(low(a))) * (j / (nv - 1))
                k = 1 + (shape(a, e) if shape else 0)
                P[j].append(V(c) + V((math.sin(a) * math.cos(e) * r[0], -math.cos(a) * math.cos(e) * r[1], math.sin(e) * r[2])) * k)
        self.sheet(P, th, mat, col, bone, closed=True, out=lambda p: p - V(c), colf=colf)
        if rim:
            self.tube([p for p in P[0]], th * 0.95, rim[0], rim[1], bone, seg=6, smooth=0, closed=True)
        return P

    def face(self, off, th, mat, col, w=72, lo=-46, hi=34, sculpt=None, colf=None, n=22, c=(0.0, -0.005, 1.632), it=5):
        """máscara: calota moldada ao rosto, esculpida por sculpt(ângulo, elevação) em metros"""
        t = self.b.bvh("Body+Masks")[0]
        c = V(c)
        g, D = [], []
        for j in range(n):
            r, q = [], []
            for i in range(n):
                a, b = i / (n - 1) * 2 - 1, j / (n - 1) * 2 - 1
                az = math.radians(w * a * math.sqrt(1 - 0.45 * b * b))
                el = math.radians(lo + (hi - lo) * (b * math.sqrt(1 - 0.35 * a * a) * 0.5 + 0.5))
                d = V((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
                L = t.ray_cast(c + d * 0.3, -d, 0.299)[3]
                r.append(None if L is None else 0.3 - L)
                q.append((d, math.degrees(az), math.degrees(el)))
            g.append(r)
            D.append(q)
        g = self._fill(g, it)
        P = [[c + D[j][i][0] * (g[j][i] + off + (sculpt(D[j][i][1], D[j][i][2]) if sculpt else 0)) for i in range(n)] for j in range(n)]
        cf = (lambda u, v: colf(*D[min(n - 1, int(v * (n - 1) + 0.5))][min(n - 1, int(u * (n - 1) + 0.5))][1:])) if colf else None
        self.sheet(P, th, mat, col, "Head", out=lambda p: p - c, colf=cf)

    def shell(self, name, planes, off, mat, col, puff=None, sub=1, it=2, colf=None, th=0.006):
        """roupa: copia a pele da peça do corpo entre planos (ponto, normal para fora), afasta e dá espessura"""
        vs, ts, ws = self.b.mesh[name]
        bm = bmesh.new()
        L = bm.verts.layers.int.new("i")
        bv = [bm.verts.new(v) for v in vs]
        for i, v in enumerate(bv):
            v[L] = i
        for t in ts:
            try:
                bm.faces.new([bv[i] for i in t])
            except ValueError:
                pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0006)
        for p, n in planes:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=n, clear_outer=True)
        # sobra só o maior pedaço contínuo (descarta fivelas e bolsos soltos da malha original)
        seen, best = set(), []
        for v in bm.verts:
            if v in seen:
                continue
            st, comp = [v], []
            seen.add(v)
            while st:
                a = st.pop()
                comp.append(a)
                for e in a.link_edges:
                    b = e.other_vert(a)
                    if b not in seen:
                        seen.add(b)
                        st.append(b)
            if len(comp) > len(best):
                best = comp
        bs = set(best)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in bs], context="VERTS")
        if sub:
            bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=sub, use_grid_fill=True)
        for _ in range(it):
            bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.normal_update()
        mv = {v: v.co + v.normal * (off + (puff(v.co) if puff else 0)) for v in bm.verts}
        for v, p in mv.items():
            v.co = p
        bm.normal_update()
        inner = {}
        bd = [e for e in bm.edges if e.is_boundary]
        fs = [f for f in bm.faces]
        for v in [v for v in bm.verts if v.is_boundary]:
            inner[v] = v.co - v.normal * (off + th)
        bm.verts.index_update()
        pts = [v.co.copy() for v in bm.verts]
        faces = [[v.index for v in f.verts] for f in fs]
        cols = [colf(f.calc_center_median()) if colf else col for f in fs]
        m = {}
        for v, p in inner.items():
            m[v.index] = len(pts)
            pts.append(p)
        for e in bd:
            lp = e.link_loops[0]
            a, b = lp.vert.index, lp.link_loop_next.vert.index
            faces.append([b, a, m[a], m[b]])
            cols.append(col)
        bm.free()
        self.put(pts, faces, mat, col, "soft", lambda i: cols[i])

    # ── peças compostas ──
    def spot(self, x, z, front=True, src="Tops", keep=torso, y=None):
        d = V((0, 1 if front else -1, 0))
        t = self.b.bvh(src, keep)[0]
        best = V()
        co = None
        for dx in (-0.03, 0, 0.03):
            for dz in (-0.03, 0, 0.03):
                h = t.ray_cast(V((x + dx, -0.5 if front else 0.5, z + dz)), d)
                if h[0]:
                    best += h[1] if h[1].dot(d) < 0 else -h[1]
                    if dx == dz == 0:
                        co = h[0]
        n = best.normalized()
        return co, n

    def pouch(self, x, z, s, col, front=True, bone="Spine1", off=0.012, flap=None, mat="cloth", keep=torso, src="Tops"):
        c, n = self.spot(x, z, front, src, keep)
        n = (n + V((0, -1 if front else 1, 0)) * 0.6).normalized()
        R = self.frame(n)
        w, h, d = s
        p = c + n * (off + d / 2)
        self.box(p, (w, h, d), mat, col, bone, rot=R, bev=0.007)
        f = flap or col
        self.box(p + R @ V((0, h * 0.3, d * 0.1)), (w * 1.06, h * 0.42, d * 1.02), mat, f, bone, rot=R, bev=0.007)
        self.box(p + R @ V((0, h * 0.1, d * 0.62)), (w * 0.28, h * 0.3, 0.006), "hard", 0x1c1c1a, bone, rot=R, bev=0.002)
        return p, R

    def strap(self, pts, w, col, bone="soft", mat="cloth", th=0.005, src="Tops", off=0.004):
        """fita sobre a superfície, passando por pontos aproximados"""
        t = self.b.bvh(src)[0]
        L = []
        pts = [V(p) for p in pts]
        for a, b in zip(pts, pts[1:]):
            k = max(2, int((b - a).length / 0.03))
            L += [a.lerp(b, i / k) for i in range(k)]
        L.append(pts[-1])
        q = []
        for p in L:
            co, n, _, _ = t.find_nearest(p)
            n = (p - co).normalized() if (p - co).length > 0.004 and (p - co).dot(n) > 0 else n
            q.append((co + n * off, n))
        for _ in range(3):
            q = [q[0]] + [((q[i - 1][0] + q[i][0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + q[i][1] + q[i + 1][1]).normalized()) for i in range(1, len(q) - 1)] + [q[-1]]
        P = []
        for i, (p, n) in enumerate(q):
            d = (q[min(len(q) - 1, i + 1)][0] - q[max(0, i - 1)][0]).normalized()
            s = d.cross(n).normalized() * w / 2
            P.append([p - s, p - s * 0.4, p + s * 0.4, p + s])
        n0 = [x[1] for x in q]
        ref = {tuple(round(c, 4) for c in v): n0[i] for i, r in enumerate(P) for v in r}
        self.sheet(P, th, mat, col, bone, out=lambda p: ref[tuple(round(c, 4) for c in p)])

    def both(self, fn):
        for s, side in ((1, "Left"), (-1, "Right")):
            fn(s, side)

    # ── finalização ──
    def finish(self, extra=()):
        if not self.f:
            return None
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([tuple(v) for v in self.v], [], self.f)
        names = []
        for m in self.fm:
            if m not in names:
                names.append(m)
        for m in names:
            me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
        me.polygons.foreach_set("material_index", [names.index(m) for m in self.fm])
        me.polygons.foreach_set("use_smooth", [True] * len(self.f))
        me.update()
        me.set_sharp_from_angle(angle=math.radians(38))
        # oclusão: raios contra o corpo e contra as próprias peças
        vs, ts = list(self.v), [tuple(f) for f in self.f]
        for n in extra:
            a, b, _ = self.b.mesh[n]
            o = len(vs)
            vs += a
            ts += [tuple(i + o for i in t) for t in b]
        tree = BVHTree.FromPolygons(vs, ts)
        rnd = random.Random(4)
        dirs = []
        while len(dirs) < 30:
            d = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
            if 0.1 < d.length < 1:
                dirs.append(d.normalized())
        ao, cv = [], []
        nb = [[] for _ in me.vertices]
        for e in me.edges:
            a, b = e.vertices
            nb[a].append(b)
            nb[b].append(a)
        for v in me.vertices:
            n = v.normal
            o = v.co + n * 0.002
            s = t = 0.0
            for d in dirs:
                d = (d + n * 1.05).normalized()
                k = max(0.0, d.dot(n))
                t += k
                h = tree.ray_cast(o, d, 0.16)
                if h[0] is not None:
                    s += k * (1 - h[3] / 0.16) ** 0.7
            ao.append(1 - 0.8 * s / t)
            c = sum(((v.co - me.vertices[i].co).normalized().dot(n) for i in nb[v.index]), 0.0) / max(1, len(nb[v.index]))
            cv.append(c)
        ca = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
        uv = me.uv_layers.new(name="UVMap")
        noise = [rnd.uniform(0.93, 1.05) for _ in me.vertices]
        for p in me.polygons:
            m, c, n = self.fm[p.index], self.fc[p.index], p.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                k = ao[vi] * noise[vi]
                wear = max(0.0, cv[vi] - 0.16) * (1.1 if m == "metal" else 0.7 if m == "hard" else 0.25)
                q = c if m == "glow" else tuple(min(1, x * k * (1 + wear) + wear * 0.09 * k) for x in c)
                ca.data[li].color = (*q, 1)
                co = me.vertices[vi].co
                uv.data[li].uv = [(co.y, co.z), (co.x, co.z), (co.x, co.y)][ax]
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        gs = {}
        for i, w in enumerate(self.w):
            top = sorted(w.items(), key=lambda x: -x[1])[:4]
            t = sum(x for _, x in top) or 1
            for b, x in top:
                gs.setdefault(b, ob.vertex_groups.new(name=b) if b not in gs else gs[b]).add([i], x / t, "REPLACE")
        print("PECA", self.name, "tri", sum(len(f) - 2 for f in self.f))
        return ob
