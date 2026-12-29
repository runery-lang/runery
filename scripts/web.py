"""Encode and independently decode an OpenType/CFF web font before saving it."""
import io
import json
from pathlib import Path
import sys
import hashlib
from fontTools.ttLib import TTFont


def normal(tag, data):
    if tag != "head":
        return data
    # A new container gets a new checksum adjustment. WOFF2 encoders set
    # head.flags bit 11 to indicate compression was applied.
    result = bytearray(data)
    result[8:12] = bytes(4)
    result[16] &= ~8
    return bytes(result)


def encode(source, flavor):
    if flavor not in ("woff", "woff2") or not source.startswith(b"OTTO"):
        raise ValueError("Expected an OpenType CFF or CFF2 font and woff or woff2")
    font = TTFont(io.BytesIO(source), recalcBBoxes=False, recalcTimestamp=False)
    original = {tag: normal(tag, font.reader[tag]) for tag in font.reader.keys()}
    font.flavor = flavor
    buf = io.BytesIO()
    font.save(buf)
    data = buf.getvalue()
    read = TTFont(io.BytesIO(data), checkChecksums=2, recalcTimestamp=False)
    if read.flavor != flavor or set(read.reader.keys()) != set(original):
        raise ValueError("Web packaging changed the set of tables")
    for tag, table in original.items():
        if normal(tag, read.reader[tag]) != table:
            raise ValueError(f"Web packaging changed the {tag} table")
    names = read["name"]
    os2 = read["OS/2"]
    axes = {a.axisTag: [a.minValue, a.defaultValue, a.maxValue]
            for a in read["fvar"].axes} if "fvar" in read else {}
    report = {
        "format": flavor, "bytes": len(data), "originalBytes": len(source),
        "sha256": hashlib.sha256(data).hexdigest(), "tables": sorted(original),
        "family": names.getBestFamilyName(), "style": names.getBestSubFamilyName(),
        "italic": bool(os2.fsSelection & 1), "weight": os2.usWeightClass,
        "stretch": [0, 50, 62.5, 75, 87.5, 100, 112.5, 125, 150, 200][os2.usWidthClass],
        "axes": axes,
    }
    return report, data


if __name__ == "__main__":
    try:
        folder = Path(sys.argv[2])
        report, data = encode((folder / "font.otf").read_bytes(), sys.argv[1])
        (folder / "encoded.bin").write_bytes(data)
        (folder / "report.json").write_text(json.dumps(report, allow_nan=False), encoding="utf8")
    except Exception as exc:
        sys.exit(str(exc))
