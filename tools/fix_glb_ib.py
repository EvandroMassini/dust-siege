# Corrige inverseBindMatrices de um GLB: divide a parte linear 3x3 por 100.
# Origem do bug: o round-trip do Blender exportou os bones em cm mas os
# inverseBindMatrices com a parte linear em escala 100x (cm vs m), o que
# inflava o skinning em ~100x no runtime (malha gigante). As translacoes ja
# estao corretas; so a parte linear precisa casar com figure.glb (identidade).
# Uso: python tools/fix_glb_ib.py [caminho_do_glb]
import json
import struct
import sys

path = (
    sys.argv[1]
    if len(sys.argv) > 1
    else r"C:\xampp\htdocs\fps\assets\soldiers\heavy.glb"
)
data = bytearray(open(path, "rb").read())

off = 12
chunks = []
while off + 8 <= len(data):
    clen, ctype = struct.unpack_from("<II", data, off)
    off += 8
    chunks.append((ctype, off, clen))
    off += clen

js = json.loads(bytes(data[chunks[0][1] : chunks[0][1] + chunks[0][2]]))
binpos = next(p for t, p, c in chunks if t == 0x004E4942)

fixed = 0
for sk in js.get("skins", []):
    ib = sk.get("inverseBindMatrices")
    if ib is None:
        continue
    acc = js["accessors"][ib]
    bv = js["bufferViews"][acc["bufferView"]]
    o = binpos + (bv.get("byteOffset") or 0) + (acc.get("byteOffset") or 0)
    for i in range(acc["count"]):
        base = o + i * 64
        for k in (0, 1, 2, 4, 5, 6, 8, 9, 10):  # bloco 3x3 em coluna-major
            v = struct.unpack_from("<f", data, base + k * 4)[0]
            struct.pack_into("<f", data, base + k * 4, v / 100.0)
        fixed += 1

open(path, "wb").write(bytes(data))
print("OK", fixed, "matrices IB corrigidas ->", path)
