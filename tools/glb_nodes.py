import struct, sys, json


def parse(path):
    d = open(path, "rb").read()
    assert d[:4] == b"glTF"
    off = 12
    js = None
    while off < len(d):
        ln, typ = struct.unpack_from("<II", d, off)
        off += 8
        if typ == 0x4E4F534A:
            js = json.loads(d[off : off + ln].decode("utf-8"))
        off += ln  # chunks sao multiplos de 4; proximo header logo apos os dados
    return js


for p in sys.argv[1:]:
    js = parse(p)
    print("===", p.split("\\")[-1])
    nodes = js.get("nodes", [])
    for i, n in enumerate(nodes):
        sc = n.get("scale")
        t = n.get("translation")
        m = n.get("matrix")
        info = f"  node[{i}] name={n.get('name')!r}"
        if sc:
            info += f" scale={[round(x, 4) for x in sc]}"
        if t:
            info += f" trans={[round(x, 4) for x in t]}"
        if m:
            info += " matrix(16)"
        if "skin" in n:
            info += " SKIN"
        if "mesh" in n:
            info += f" mesh={n['mesh']}"
        if "children" in n:
            info += f" children={n['children'][:6]}{'...' if len(n['children']) > 6 else ''}"
        print(info)
    for i, m in enumerate(js.get("meshes", [])):
        for pi, pr in enumerate(m.get("primitives", [])):
            acc = js["accessors"][pr["attributes"]["POSITION"]]
            mn, mx = acc.get("min"), acc.get("max")
            if mn and mx:
                h = mx[1] - mn[1]
                print(
                    f"  mesh[{i}].prim[{pi}] pos min={[round(v, 2) for v in mn]} max={[round(v, 2) for v in mx]} height={round(h, 2)}"
                )
