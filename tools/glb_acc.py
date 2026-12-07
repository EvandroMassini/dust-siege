import struct, json, sys


def read_glb(path):
    with open(path, "rb") as f:
        data = f.read()
    assert data[:4] == b"glTF", "not glb"
    off = 12
    chunks = []
    while off < len(data):
        clen, ctype = struct.unpack_from("<II", data, off)
        off += 8
        chunks.append((ctype, data[off : off + clen]))
        off += clen
    js = next(c for t, c in chunks if t == 0x4E4F534A)
    j = json.loads(js.decode("utf-8"))
    return j, data


path = sys.argv[1]
j, data = read_glb(path)
print("===", path.split("\\")[-1])
print("scenes:", len(j.get("scenes", [])), "nodes:", len(j.get("nodes", [])))
# nodes com matrix
for i, n in enumerate(j.get("nodes", [])):
    if "matrix" in n:
        m = n["matrix"]
        # escala ~ diagonais
        sc = (round(m[0], 5), round(m[5], 5), round(m[10], 5))
        print(f"  node[{i}] {n.get('name', '?')!r} MATRIX scale~{sc}")
# accessors POSITION min/max
acc = j.get("accessors", [])
bv = j.get("bufferViews", [])
for i, a in enumerate(acc):
    if a.get("type") == "VEC3" and "min" in a:
        mn, mx = a["min"], a["max"]
        # so se for POSITION (usado como tal) - heuristica: accessor pequeno index
        print(
            f"  acc[{i}] VEC3 min={[round(v, 3) for v in mn]} max={[round(v, 3) for v in mx]}"
        )
print("skins:", len(j.get("skins", [])))
for s in j.get("skins", []):
    print(
        "  skin joints:",
        len(s.get("joints", [])),
        "inverseBindMatrices:",
        s.get("inverseBindMatrices"),
    )
