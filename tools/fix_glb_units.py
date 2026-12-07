"""Corrige unidades de um GLB: escala os accessors POSITION por um fator (ex.: metros -> cm).

Uso: python fix_glb_units.py <entrada.glb> <saida.glb> [fator=100]

Escala in-place os floats VEC3 dos accessors usados como POSITION em todas as
meshes, atualizando min/max no chunk JSON. Normais/tangentes (vetores unitarios)
nao sao afetados por escala uniforme; ossos/animacoes (ja em cm) ficam intactos.
"""

import struct
import json
import sys


def parse_glb(data):
    assert data[:4] == b"glTF", "nao e GLB"
    off = 12
    chunks = []
    while off + 8 <= len(data):
        clen, ctype = struct.unpack_from("<II", data, off)
        off += 8
        chunks.append((ctype, data[off : off + clen]))
        off += clen
    return chunks


def main():
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else src
    factor = float(sys.argv[3]) if len(sys.argv) > 3 else 100.0

    with open(src, "rb") as f:
        data = f.read()
    chunks = parse_glb(data)
    json_bytes = next(c for t, c in chunks if t == 0x4E4F534A)
    bin_bytes = next((c for t, c in chunks if t == 0x004E4942), b"")

    j = json.loads(json_bytes.decode("utf-8"))
    accs = j.get("accessors", [])
    bvs = j.get("bufferViews", [])
    buf = bytearray(bin_bytes)

    n_scaled = 0
    for mi, mesh in enumerate(j.get("meshes", [])):
        for prim in mesh.get("primitives", []):
            attrs = prim.get("attributes", {})
            if "POSITION" not in attrs:
                continue
            ai = attrs["POSITION"]
            a = accs[ai]
            assert a.get("componentType") == 5126, f"acc {ai}: componentType != FLOAT"
            assert a.get("normalized", False) is False, f"acc {ai}: normalized"
            assert "sparse" not in a, f"acc {ai}: sparse nao suportado"
            bv = bvs[a["bufferView"]]
            stride = bv.get("byteStride") or 12
            base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
            count = a["count"]
            for i in range(count):
                o = base + i * stride
                for k in range(3):
                    v = struct.unpack_from("<f", buf, o + k * 4)[0]
                    struct.pack_into("<f", buf, o + k * 4, v * factor)
            # atualiza min/max
            if "min" in a and "max" in a:
                a["min"] = [v * factor for v in a["min"]]
                a["max"] = [v * factor for v in a["max"]]
            n_scaled += 1

    # reconstrói o GLB: JSON (padronizado com espacos) + BIN
    json_out = json.dumps(j, separators=(",", ":")).encode("utf-8")
    json_out += b" " * ((4 - len(json_out) % 4) % 4)
    bin_out = bytes(buf)
    bin_out += b"\x00" * ((4 - len(bin_out) % 4) % 4)

    total = 12 + 8 + len(json_out) + 8 + len(bin_out)
    with open(dst, "wb") as f:
        f.write(b"glTF")
        f.write(struct.pack("<II", 2, total))
        f.write(struct.pack("<II", len(json_out), 0x4E4F534A))
        f.write(json_out)
        f.write(struct.pack("<II", len(bin_out), 0x004E4942))
        f.write(bin_out)
    print(f"OK: {n_scaled} accessors POSITION escalados por {factor:g}x -> {dst}")


if __name__ == "__main__":
    main()
