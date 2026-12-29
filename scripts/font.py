"""Static CFF exporter and round-trip verifier. No installation or network."""
from pathlib import Path
import hashlib
import io
import json
import math
import re
import sys

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.otlLib.maxContextCalc import maxCtxFont
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
import pathops
import uharfbuzz as hb

from opentype import Layout, verify_pairs
from opentype_metadata import setup_tables, verify_metadata
from outlines import union, contours


def legacy_tables(builder, data, chars, widths, source, names, tag, top, bottom):
    """Keep the historical study files and their recorded SHA-256s reproducible."""
    family = "Counterform " + data["preset"]["family"]
    ps = ("CF" + re.sub("[^A-Za-z0-9]", "", family[12:]))[:48] + "-Regular"
    builder.setupCFF(ps, {"FullName": family + " Regular", "FamilyName": family,
                          "Weight": "Regular"}, chars, {})
    builder.setupHorizontalMetrics(widths)
    builder.setupHorizontalHeader(ascent=top, descent=bottom)
    builder.setupNameTable(dict(familyName=family, styleName="Regular", uniqueFontIdentifier=ps + "-" + tag,
                                fullName=family + " Regular", psName=ps, version="Version 0.100"))
    builder.setupOS2(
        sTypoAscender=top, sTypoDescender=bottom, sTypoLineGap=0,
        usWinAscent=top, usWinDescent=-bottom, fsSelection=64, usWeightClass=400,
        sCapHeight=round(source[names["H"]].bounds[3]) if "H" in names else 0,
        sxHeight=round(source[names["x"]].bounds[3]) if "x" in names else 0,
    )
    builder.setupPost()


def legacy_pairs(blob, names, advances, pairs):
    font = hb.Font(hb.Face(blob))
    font.scale = (1000, 1000)

    def shape_text(text):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.direction = "ltr"
        buf.script = "Latn"
        buf.language = "en"
        hb.shape(font, buf, {"kern": True})
        if len(buf.glyph_infos) != len(text) or any(g.codepoint == 0 for g in buf.glyph_infos):
            raise ValueError("Unexpected .notdef or substitution in " + text)
        return sum(pos.x_advance for pos in buf.glyph_positions)

    for key in names:
        if shape_text(key) != advances[key]:
            raise ValueError("Shaped width changed for " + key)
    result = []
    for a, b, value in pairs:
        adjustment = shape_text(a + b) - advances[a] - advances[b]
        if adjustment != value:
            raise ValueError("Kerning mismatch in " + a + b)
        result.append((a, b, adjustment))
    return result


def build(data):
    if data.get("format") != "counterform-outline/1" or data.get("em") != 1000:
        raise ValueError("Expected a Runery outline snapshot in 1000 design units")
    layout = Layout(data) if "opentype" in data or any(len(g["key"]) != 1 for g in data["glyphs"]) else None
    builder = FontBuilder(1000, isTTF=False)
    builder.font.recalcTimestamp = False
    builder.font["head"].created = builder.font["head"].modified = 3849292800
    chars, cmap, widths, source, names = {}, {}, {}, {}, {}

    def write(gid, advance, layers, boundary=None):
        w = round(advance)
        # Widths are explicit Type 2 charstring operands, relative to a zero
        # nominalWidthX. Avoid overflowing its signed integer representation.
        if not 0 <= w <= 32767:
            raise ValueError(f"Advance for {gid!r} must round to 0–32767 font units, got {advance}")
        ink = union(layers)
        if layers and not ink.area:
            raise ValueError("No ink for " + gid)
        pen = T2CharStringPen(w, None, roundTolerance=0)
        if boundary is None:
            ink.draw(pen)
        elif boundary:
            parse_path(boundary, pen)
        chars[gid] = pen.getCharString()
        widths[gid] = (w, round(ink.bounds[0]))
        source[gid] = ink

    cell = layout.meta.get("fixedPitch") if layout else None
    if cell is None:
        write(".notdef", 590, ["M60 0H530V700H60ZM104 44V656H486V44Z"])
    else:
        # Fit the generated box inside even a narrow cell. No authored
        # drawing, bearing or advance is rescaled.
        span = min(470, cell * .8)
        left, right = (cell - span) / 2, (cell + span) / 2
        stem = min(44, span * .15)
        write(".notdef", cell, [f"M{left} 0H{right}V700H{left}Z"
                                f"M{left+stem} 44V656H{right-stem}V44Z"])
    if layout:
        names, cmap = layout.names, layout.cmap
    for g in data["glyphs"]:
        key = g["key"]
        if not layout:
            cp = ord(key)
            if cp in cmap or 0xD800 <= cp <= 0xDFFF:
                raise ValueError("Invalid or duplicate scalar")
            names[key] = cmap[cp] = f"uni{cp:04X}" if cp < 65536 else f"u{cp:X}"
        write(names[key], g["advance"], g["layers"], g.get("boundary"))
    builder.setupGlyphOrder(list(chars))
    builder.setupCharacterMap(cmap)
    top = max(910, math.ceil(max(p.bounds[3] for p in source.values())))
    bottom = min(-255, math.floor(min(p.bounds[1] for p in source.values())))
    # Avoid accidental identity across edits. Adding a proof never changes the font.
    identity = data
    if "opentype" in data:
        identity = {**data, "opentype": {k: v for k, v in data["opentype"].items() if k != "proofs"}}
    tag = hashlib.sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()[:12]
    # Variation masters must keep identical coverage even when a pair reaches zero.
    pairs = [(a, b, round(v)) for a, b, v in data["pairs"] if round(v) or data.get("variableMaster")]
    if layout:
        setup_tables(builder, chars, widths, source, cmap, layout.meta, tag, top, bottom)
        features = layout.fea(pairs)
        if features:
            addOpenTypeFeaturesFromString(builder.font, features)
            builder.font["OS/2"].usMaxContext = maxCtxFont(builder.font)
    else:
        legacy_tables(builder, data, chars, widths, source, names, tag, top, bottom)
        if pairs:
            rules = ["pos %s %s %d;" % (names[a], names[b], v) for a, b, v in pairs]
            addOpenTypeFeaturesFromString(builder.font, "feature kern {\n" + "\n".join(rules) + "\n} kern;")

    out = io.BytesIO()
    builder.save(out)
    blob = out.getvalue()

    # Parse the exact saved bytes. Catch changes in ink, holes, metrics and layout.
    parsed = TTFont(io.BytesIO(blob), checkChecksums=2)
    if parsed.getBestCmap() != cmap:
        raise ValueError("Unicode mapping changed during compilation")
    if parsed.getGlyphOrder() != list(chars):
        raise ValueError("Glyph order or names changed during compilation")
    glyphs = parsed.getGlyphSet()
    result, advances = {}, {}
    worst = 0
    for key, gid in names.items():
        advances[key] = parsed["hmtx"][gid][0]
        if advances[key] != widths[gid][0]:
            raise ValueError("Advance mismatch in " + key)
        shape = pathops.Path()
        glyphs[gid].draw(shape.getPen())
        # Retain raw emitted edges. A simplify operation can change the knots.
        original = source[gid]
        delta = abs(original.area - shape.area)
        worst = max(worst, delta)
        if delta > max(1., original.area * .0001) or len(list(original.contours)) != len(list(shape.contours)):
            raise ValueError(f"{gid} changed during compilation (Δ area {delta})")
        result[key] = contours(shape)

    summary = dict(glyphs=len(names), pairs=len(pairs), maxAreaChange=round(worst, 4),
                   sha256=hashlib.sha256(blob).hexdigest())
    if layout:
        verify_metadata(parsed, layout.meta)
        advances_by_id = hb.Font(hb.Face(blob))
        advances_by_id.scale = (1000, 1000)
        if cell is not None and advances_by_id.get_glyph_h_advance(0) != cell:
            raise ValueError("HarfBuzz measured the wrong fixedPitch advance for .notdef")
        for gid, key in enumerate(names, 1):
            if advances_by_id.get_glyph_h_advance(gid) != advances[key]:
                raise ValueError(f"HarfBuzz disagrees with the saved advance of {key!r}")
        adjustments = verify_pairs(blob, names, pairs, layout.features)
        summary["opentype"] = layout.verify(blob, pairs)
    else:
        adjustments = legacy_pairs(blob, names, advances, pairs)
    return blob, summary, result, {"advances": advances, "pairs": adjustments}


if __name__ == "__main__":
    data = json.loads(Path(sys.argv[2]).read_text(encoding="utf8")) if len(sys.argv) > 2 else json.load(sys.stdin)
    try:
        blob, summary, paths, metrics = build(data)
    except ValueError as error:
        sys.exit(str(error))
    Path(sys.argv[1]).write_bytes(blob)
    result = json.dumps({"verification": summary, "contours": paths, "metrics": metrics}, separators=(",", ":"))
    if len(sys.argv) > 3:
        Path(sys.argv[3]).write_text(result, encoding="utf8")
    else:
        print(result)
