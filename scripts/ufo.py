"""Read and write editable UFO 3 source without running external feature files."""
import json
import math
from pathlib import Path
import sys
from types import SimpleNamespace

from fontTools.pens.pointPen import PointToSegmentPen
from fontTools.ufoLib import UFOReader, UFOWriter

from opentype import Layout, fixed_advances
from opentype_metadata import EMBEDDING
from outlines import Contours

KEY = "org.runery.sourceKey"
RECIPE = "org.runery.layout"
INFO = {
    "family": "familyName", "style": "styleName", "psName": "postscriptFontName",
    "weight": "openTypeOS2WeightClass", "width": "openTypeOS2WidthClass",
    "vendorID": "openTypeOS2VendorID", "italicAngle": "italicAngle",
    "copyright": "copyright", "trademark": "trademark", "license": "openTypeNameLicense",
    "licenseURL": "openTypeNameLicenseURL", "manufacturer": "openTypeNameManufacturer",
    "designer": "openTypeNameDesigner", "designerURL": "openTypeNameDesignerURL",
    "vendorURL": "openTypeNameManufacturerURL", "description": "openTypeNameDescription",
    "sampleText": "openTypeNameSampleText", "ascender": "ascender", "descender": "descender",
    "capHeight": "capHeight", "xHeight": "xHeight", "lineGap": "openTypeHheaLineGap",
    "underlinePosition": "postscriptUnderlinePosition", "underlineThickness": "postscriptUnderlineThickness",
}
UNITS = {"ascender", "descender", "capHeight", "xHeight", "lineGap", "underlinePosition", "underlineThickness"}


def points(pen, contours):
    # Preserve the original start, cubic handles and explicit closing segment.
    for edges in contours:
        pen.beginPath()
        for i, edge in enumerate(edges):
            incoming = edges[i - 1]
            dx = edge[1][0] - edge[0][0]
            dy = edge[1][1] - edge[0][1]
            u = edge[0][0] - incoming[-2][0]
            v = edge[0][1] - incoming[-2][1]
            smooth = (len(incoming) == 4 or len(edge) == 4) and dx*u + dy*v > 0 and abs(dx*v-dy*u) < 1e-5
            pen.addPoint(tuple(edge[0]), segmentType="curve" if len(incoming) == 4 else "line", smooth=smooth)
            for handle in edge[1:-1]:
                pen.addPoint(tuple(handle))
        pen.endPath()


def write_ufo(path, data):
    layout = Layout(data)
    meta = layout.meta
    fields = {v: meta[k] for k, v in INFO.items() if k in meta}
    major, minor = meta["version"].split(".")
    fields.update(unitsPerEm=1000, versionMajor=int(major), versionMinor=int(minor))
    if "fixedPitch" in meta:
        # The public UFO field is a boolean. The Runery recipe in lib.plist
        # preserves the exact cell, including when a font editor edits a width.
        fields["postscriptIsFixedPitch"] = True
        fields["openTypeOS2Panose"] = [2, 0, 0, 9, 0, 0, 0, 0, 0, 0]
    # UFO uses a list of bit positions. OS/2 uses the corresponding bit mask.
    mask = EMBEDDING[meta["embedding"]]
    fields["openTypeOS2Type"] = [i for i in range(16) if mask & (1 << i)]
    features = layout.fea([])
    with UFOWriter(path, formatVersion=3, fileCreator="org.runery") as out:
        out.writeInfo(SimpleNamespace(**fields))
        out.writeLib({"public.glyphOrder": list(layout.names.values()), RECIPE: json.dumps({
            "options": data["opentype"], "features": features,
        }, ensure_ascii=False)})
        out.writeFeatures(features)
        out.writeKerning({(layout.names[a], layout.names[b]): v for a, b, v in data["pairs"]})
        glyphs = out.getGlyphSet()
        for g in data["glyphs"]:
            key = g["key"]
            anchors = [{"name": k, "x": x, "y": y} for k, (x, y) in g["anchors"].items()]
            obj = SimpleNamespace(width=g["advance"], unicodes=layout.unicode[key],
                                  anchors=anchors, lib={KEY: key})
            glyphs.writeGlyph(layout.names[key], obj, lambda pen: points(pen, g["contours"]))
        glyphs.writeContents()
        out.writeLayerContents()
    return layout


class ClosedPen(Contours):
    skipMissingComponents = False
    reverseFlipped = True

    def _endPath(self):
        raise ValueError("An open contour cannot become a Runery glyph")


def read_ufo(path, check_fixed=False):
    warnings = []
    with UFOReader(path) as reader:
        info = SimpleNamespace()
        reader.readInfo(info)
        if check_fixed and (not getattr(info, "postscriptIsFixedPitch", False) or
                            getattr(info, "openTypeOS2Panose", [])[:4] != [2, 0, 0, 9]):
            raise ValueError("UFO lost its public fixed-pitch flag or PANOSE proportion")
        lib = reader.readLib()
        em = getattr(info, "unitsPerEm", 1000)
        if not math.isfinite(em) or em <= 0:
            raise ValueError("Invalid unitsPerEm")
        scale = 1000 / em
        if scale != 1:
            warnings.append(f"Scaled {em} units per em to 1000")
        if len(reader.getLayerNames()) > 1:
            warnings.append("Imported only the default drawing layer")
        glyphs = reader.getGlyphSet()
        ordered = list(dict.fromkeys(n for n in [*lib.get("public.glyphOrder", []), *glyphs.keys()]
                                     if n in glyphs and n != ".notdef"))
        if not ordered:
            raise ValueError("No drawable glyphs in the default layer")
        opts = json.loads(lib.get(RECIPE, "{}"))
        options = opts.get("options", {})
        features = reader.readFeatures()
        if features != opts.get("features", ""):
            warnings.append("External feature text returned separately. Translate it to Runery rules before compiling.")
            for k in ("features", "marks", "proofs"):
                options.pop(k, None)
        meta = {k: getattr(info, v) for k, v in INFO.items() if getattr(info, v, None) is not None}
        for key in UNITS.intersection(meta):
            meta[key] = round(meta[key] * scale)
        if hasattr(info, "versionMajor"):
            meta["version"] = f"{info.versionMajor}.{getattr(info, 'versionMinor', 0):03}"
        if hasattr(info, "openTypeOS2Type"):
            bits = info.openTypeOS2Type
            if (len(bits) > 1 or any(type(bit) is not int or bit not in (1, 2, 3) for bit in bits)):
                raise ValueError(f"Unsupported openTypeOS2Type {bits}. Cannot preserve these embedding flags.")
            mask = 1 << bits[0] if bits else 0
            meta["embedding"] = next(name for name, code in EMBEDDING.items() if code == mask)
        elif "embedding" in options.get("metadata", {}):
            meta["embedding"] = options["metadata"]["embedding"]
        recorded_cell = options.get("metadata", {}).get("fixedPitch")
        fixed = getattr(info, "postscriptIsFixedPitch", recorded_cell is not None)
        options["metadata"] = meta
        options["glyphs"] = {}
        keys, drawings = {}, []
        for name in ordered:
            obj = SimpleNamespace(width=0, anchors=[], lib={}, unicodes=[])
            pen = ClosedPen(glyphs)
            try:
                glyphs.readGlyph(name, obj, PointToSegmentPen(pen))
            except Exception as error:
                raise ValueError(f"{name}: {error}") from error
            default = chr(obj.unicodes[0]) if obj.unicodes else name
            key = obj.lib.get(KEY, default)
            if key in options["glyphs"]:
                raise ValueError(f"Duplicate source key {key!r} on {name}. Give the drawing a distinct name or mapping.")
            keys[name] = key
            options["glyphs"][key] = {"name": name, "unicode": obj.unicodes}
            anchors = {}
            for a in obj.anchors:
                if not a.get("name"):
                    warnings.append(f"{name}: omitted unnamed anchor")
                    continue
                if a["name"] in anchors:
                    raise ValueError(f"{name}: repeated anchor {a['name']}")
                anchors[a["name"]] = [a["x"] * scale, a["y"] * scale]
            contours = [[[[x*scale, y*scale] for x, y in edge] for edge in contour] for contour in pen.paths]
            drawings.append(dict(key=key, advance=obj.width*scale, anchors=anchors, contours=contours))
        # Apply UFO exception precedence: glyph-glyph, glyph-group, group-glyph, group-group.
        groups = reader.readGroups()
        pairs = {}
        kerning = reader.readKerning()
        order = sorted(kerning, key=lambda pair: (pair[0] not in groups, pair[1] not in groups))
        for left, right in order:
            if left not in keys and left not in groups or right not in keys and right not in groups:
                warnings.append(f"Skipped kerning for omitted glyphs {left} {right}")
                continue
            for a in groups.get(left, [left]):
                for b in groups.get(right, [right]):
                    if a in keys and b in keys:
                        pairs[(keys[a], keys[b])] = kerning[(left, right)] * scale
        applied = [[a, b, v] for (a, b), v in pairs.items()]
        if fixed:
            if recorded_cell is None:
                # An external UFO carries just a flag. Infer its cell after
                # scaling and check every other glyph and effective pair.
                width = next((g["advance"] for g in drawings if g["advance"]), 0)
                if not width or not width.is_integer():
                    raise ValueError("A fixedPitch UFO needs a positive integer advance at 1000 units per em")
                recorded_cell = int(width)
            fixed_advances(recorded_cell, drawings, applied,
                           {key: g["unicode"] for key, g in options["glyphs"].items()}, options.get("marks", []))
            meta["fixedPitch"] = recorded_cell
        return dict(name=meta.get("family", path.stem), glyphs=drawings, features=features, opentype=options,
                    pairs=applied, warnings=warnings)


if __name__ == "__main__":
    try:
        path = Path(sys.argv[1])
        if len(sys.argv) == 4:
            source = json.loads(Path(sys.argv[3]).read_text(encoding="utf8"))
            expected = write_ufo(path, source)
        result = read_ufo(path, len(sys.argv) == 4 and "fixedPitch" in expected.meta)
        if len(sys.argv) == 4:
            mapping = result["opentype"]["glyphs"]
            if {k: v["unicode"] for k, v in mapping.items()} != expected.unicode:
                raise ValueError("UFO changed the character map")
            if {k: v["name"] for k, v in mapping.items()} != expected.names:
                raise ValueError("UFO changed glyph names")
            if result["opentype"]["metadata"]["embedding"] != expected.meta["embedding"]:
                raise ValueError("UFO changed the embedding flags")
            if result["opentype"]["metadata"].get("fixedPitch") != expected.meta.get("fixedPitch"):
                raise ValueError("UFO changed the fixedPitch advance")
            if result["features"] != expected.fea([]):
                raise ValueError("UFO changed the feature source")
        Path(sys.argv[2]).write_text(json.dumps(result, allow_nan=False), encoding="utf8")
    except Exception as e:
        sys.exit(f"UFO: {e}")
