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
        off += ln
    return js


for p in sys.argv[1:]:
    js = parse(p)
    print("===", p.split("\\")[-1])
    anims = js.get("animations", [])
    print("  anims:", len(anims))
    for a in anims[:60]:
        print("   -", a.get("name"))
    # canais de ESCALA em qualquer animacao (path termina em .scale)
    scale_targets = set()
    for a in anims:
        for ch in a.get("channels", []):
            if ch["target"]["path"].endswith(".scale"):
                scale_targets.add(ch["target"]["path"])
    print("  scale-channels:", sorted(scale_targets) or "none")
    # nomes dos alvos de rota/translate (amostra)
    tgt = set()
    for a in anims:
        for ch in a.get("channels", []):
            tgt.add(
                ch["target"]["path"].split(".")[-2]
                if "." in ch["target"]["path"]
                else "?"
            )
    print("  targets sample:", sorted(tgt)[:10])
