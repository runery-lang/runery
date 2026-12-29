"""Merge checked static masters into a CFF2 variable font and read the final bytes."""
from pathlib import Path
import hashlib
import io
import math
import json
import sys

from fontTools.cffLib.specializer import commandsToProgram, specializeCommands
from fontTools.designspaceLib import DesignSpaceDocument
from fontTools.fontBuilder import FontBuilder
from fontTools.misc.psCharStrings import T2CharString
from fontTools.pens.recordingPen import RecordingPen
from fontTools.otlLib.builder import buildStatTable
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from fontTools.varLib import build as merge

from font import build
from opentype import Layout, font_for, verify_pairs
from opentype_metadata import slug, verify_metadata
from outlines import Contours


class VariableContours(Contours):
    def _closePath(self):
        # A blend evaluates in floating point. Ignore only its roundoff
        # when deciding whether a real closing segment was implicit.
        if math.dist(self.start, self.last) > 1e-7:
            self._lineTo(self.start)


def describe(location):
    return ", ".join(f"{tag}={value}" for tag, value in location.items())


def save_json(path, data):
    path.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False), encoding="utf8")


def read_font(blob):
    return TTFont(io.BytesIO(blob), checkChecksums=2, recalcTimestamp=False)


def designspace(request):
    doc = DesignSpaceDocument()
    for axis in request["axes"]:
        doc.addAxisDescriptor(name=axis["name"], tag=axis["tag"], minimum=axis["min"],
                              default=axis["default"], maximum=axis["max"],
                              labelNames={"en": axis["name"]})

    def by_name(location):
        return {a["name"]: location[a["tag"]] for a in request["axes"]}

    for i, master in enumerate(request["masters"]):
        location = master["location"]
        data = master["data"]
        data.update(opentype=request["opentype"], variableMaster=True)
        try:
            blob, _, _, _ = build(data)
            font = read_font(blob)
            doc.addSourceDescriptor(name="master" + str(i), location=by_name(location), font=font)
        except Exception as e:
            raise ValueError(f"Master {describe(location)}: {e}") from e
    for instance in request["instances"]:
        doc.addInstanceDescriptor(styleName=instance["name"], location=by_name(instance["location"]))
    return doc


def blend_outline(name, recordings, model):
    operators = {"moveTo": "rmoveto", "lineTo": "rlineto", "curveTo": "rrcurveto"}

    def fixed(x):
        return round(x * 65536) / 65536

    commands = []
    previous = [[0] * len(recordings) for _ in range(2)]
    if any(len(r) != len(recordings[0]) for r in recordings):
        raise ValueError(f"Incompatible CFF command count for {name}")
    for steps in zip(*recordings):
        op, points = steps[0]
        if any(kind != op or len(path) != len(points) for kind, path in steps):
            raise ValueError(f"Incompatible CFF commands for {name}")
        if op == "closePath":
            continue
        args = []
        for i in range(len(points)):
            for d in (0, 1):
                values = [path[i][d] for _, path in steps]
                absolute = model.getDeltas(values, round=fixed)
                delta = [a - b for a, b in zip(absolute, previous[d])]
                previous[d] = absolute
                if any(abs(n) >= 32768 for n in delta):
                    raise ValueError(f"CFF2 coordinate out of range in {name}")
                delta = [int(v) if v == int(v) else v for v in delta]
                args.append(delta + [1] if any(delta[1:]) else delta[0])
        commands.append((operators[op], args))
    commands = specializeCommands(commands, generalizeFirst=False, maxstack=513)
    return T2CharString(program=commandsToProgram(commands))


def cff2(doc, request):
    # varLib's ordinary CFF2 merge rounds near-integer relative deltas. Across
    # a long curve they can drift enough to open a seam or create an extra
    # closing edge. Quantize each *absolute* point to Type 2's 16.16 precision
    # first. Coincident knots then have identical variation deltas, even after
    # hundreds of relative moves. varLib still builds HVAR, MVAR and layout.
    font, model, _ = merge(doc, exclude=["CFF2"])
    masters = [m["data"]["glyphs"] for m in request["masters"]]
    strings = {}
    for gid, name in enumerate(font.getGlyphOrder()):
        recordings = []
        for master in masters:
            pen = RecordingPen()
            if gid == 0:
                doc.sources[0].font.getGlyphSet()[name].draw(pen)
            else:
                # Read the original reviewed boundary. A static CFF1 copy
                # has already rounded every relative move to 16.16.
                parse_path(master[gid - 1]["boundary"], pen)
            recordings.append(pen.value)
        strings[name] = blend_outline(name, recordings, model)
    # CFF2 drops the CFF1 name index. Preserve production names in post.
    del font["CFF "]
    post = font["post"]
    post.formatType, post.mapping, post.extraNames = 2.0, {}, []
    FontBuilder(font=font).setupCFF2(strings, regions=model.supports[1:])
    return font


def metadata(font, request):
    """Use real named instances for STAT instead of inventing style names."""
    defaults = {a["tag"]: a["default"] for a in request["axes"]}
    axes = {a.axisTag: dict(tag=a.axisTag, name=a.axisNameID, values=[]) for a in font["fvar"].axes}
    locations = []
    for inst in font["fvar"].instances:
        location = inst.coordinates
        if len(axes) == 1:
            tag = next(iter(axes))
            axes[tag]["values"].append(dict(name=inst.subfamilyNameID, value=location[tag],
                                            flags=2 if location == defaults else 0))
        else:
            locations.append(dict(name=inst.subfamilyNameID, location=location,
                                  flags=2 if location == defaults else 0))
    names = font["name"]
    buildStatTable(font, list(axes.values()), locations, elidedFallbackName=names.getBestSubFamilyName(),
                   macNames=any(n.platformID == 1 for n in names.names))
    # The default master alone does not identify a variable font. Hash every
    # axis, style and master so a change near an extreme gets a fresh ID.
    identity = {k: request[k] for k in ("axes", "instances")}
    identity["masters"] = [
        {"location": m["location"], "data": {k: v for k, v in m["data"].items() if k != "opentype"}}
        for m in request["masters"]
    ]
    identity["opentype"] = {k: v for k, v in request["opentype"].items() if k != "proofs"}
    tag = hashlib.sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()[:12]
    ps = names.getDebugName(6)
    prefix = slug(names.getBestFamilyName())[:48]
    for rec in list(names.names):
        if rec.nameID == 3:
            names.setName(ps + "-VF-" + tag, 3, rec.platformID, rec.platEncID, rec.langID)
            names.setName(prefix, 25, rec.platformID, rec.platEncID, rec.langID)


def check_tables(font, request, layout):
    for tag in ("fvar", "HVAR", "STAT", "CFF2"):
        if tag not in font:
            raise ValueError(f"Missing {tag} after variable compilation")
    if font.getBestCmap() != layout.cmap or font.getGlyphOrder() != [".notdef", *layout.names.values()]:
        raise ValueError("Glyph order or character mapping changed in the variable font")
    fvar = font["fvar"]
    if len(fvar.axes) != len(request["axes"]) or len(fvar.instances) != len(request["instances"]):
        raise ValueError("Axis or instance count changed during serialization")
    for axis, spec in zip(fvar.axes, request["axes"]):
        actual = (axis.minValue, axis.defaultValue, axis.maxValue)
        expect = (spec["min"], spec["default"], spec["max"])
        if font["name"].getDebugName(axis.axisNameID) != spec["name"]:
            raise ValueError(f"Wrong OpenType axis label for {spec['tag']}")
        if axis.axisTag != spec["tag"] or any(abs(a - b) > 1 / 65536 for a, b in zip(actual, expect)):
            raise ValueError(f"Wrong OpenType axis range for {spec['tag']}")
    for instance, spec in zip(fvar.instances, request["instances"]):
        if (font["name"].getDebugName(instance.subfamilyNameID) != spec["name"] or
                any(abs(instance.coordinates[k] - v) > 1 / 65536 for k, v in spec["location"].items())):
            raise ValueError(f"Wrong OpenType instance {spec['name']}")


def sample(blob, font, masters, location, weights):
    # Compare HarfBuzz's rounded, shaped metrics against an independent
    # interpolation of the integer source metrics. A non-master can differ
    # by a unit because the device tables themselves use integer deltas.
    exact = len(weights) == 1
    tolerance = 0 if exact else 1

    def interpolate(accessor):
        return sum(w * round(accessor(masters[i])) for i, w in weights)

    cell = masters[0]["opentype"].get("metadata", {}).get("fixedPitch")
    rows = []
    for j, g in enumerate(masters[0]["glyphs"]):
        anchors = {k: [interpolate(lambda m: m["glyphs"][j]["anchors"][k][d]) for d in (0, 1)]
                   for k in g["anchors"]}
        # All fixed-pitch masters have the same integer advances. Compare
        # directly with the default master, including between grid stops.
        width = g["advance"] if cell is not None else interpolate(lambda m: m["glyphs"][j]["advance"])
        rows.append(dict(g, anchors=anchors, advance=width))
    layout = Layout(dict(masters[0], glyphs=rows))
    pairs = [(a, b, interpolate(lambda m: m["pairs"][j][2]))
             for j, (a, b, _) in enumerate(masters[0]["pairs"])]
    kern = verify_pairs(blob, layout.names, pairs, layout.features, variations=location, tolerance=tolerance)
    review = layout.verify(blob, kern, variations=location, tolerance=2 * tolerance)
    hb = font_for(blob, location)
    glyphs = font.getGlyphSet(location=location)
    if cell is not None and (hb.get_glyph_h_advance(0) != cell or glyphs[".notdef"].width != cell):
        raise ValueError("Variable .notdef changed its fixedPitch advance")
    contours, advances = {}, {}
    for gid, g in enumerate(rows, 1):
        key = g["key"]
        name = layout.names[key]
        advance = hb.get_glyph_h_advance(gid)
        if cell is not None and (advance != g["advance"] or glyphs[name].width != g["advance"]):
            raise ValueError(f"Variable fixedPitch expected {g['advance']} for {key!r}, "
                             f"got {advance} in HarfBuzz and {glyphs[name].width} in HVAR")
        if abs(advance - g["advance"]) > tolerance:
            raise ValueError(f"Advance of {key!r}: expected {g['advance']}, HarfBuzz measured {advance}")
        advances[key] = advance
        pen = VariableContours()
        glyphs[name].draw(pen)
        contours[key] = pen.paths
    return dict(contours=contours, advances=advances, pairs=kern), review


def main(folder):
    request = json.loads((folder / "input.json").read_text(encoding="utf8"))
    doc = designspace(request)
    variable = cff2(doc, request)
    variable.recalcTimestamp = False
    metadata(variable, request)
    out = io.BytesIO()
    variable.save(out)
    blob = out.getvalue()
    parsed = read_font(blob)
    masters = [m["data"] for m in request["masters"]]
    check_tables(parsed, request, Layout(masters[0]))
    summary = dict(format="CFF2", sha256=hashlib.sha256(blob).hexdigest(), pairs=len(masters[0]["pairs"]),
                   readback=[])
    for i, probe in enumerate(request["samples"]):
        location = probe["location"]
        try:
            result, checks = sample(blob, parsed, masters, location, probe["weights"])
        except Exception as e:
            raise ValueError(f"CFF2 at {describe(location)}: {e}") from e
        # One sample at a time keeps readback memory independent of grid size.
        save_json(folder / f"sample-{i}.json", result)
        if i == 0:
            # Registered axes determine the values legacy applications read.
            checks["metadata"].update(weight=variable["OS/2"].usWeightClass,
                                      width=variable["OS/2"].usWidthClass,
                                      italicAngle=variable["post"].italicAngle)
            verify_metadata(parsed, checks["metadata"])
            checks["metadata"]["italicAngle"] = parsed["post"].italicAngle
            summary["opentype"] = checks
        summary["readback"].append(dict(location=location, proofs=checks["proofs"],
                                         substitutions=checks["substitutions"], markChecks=checks["markChecks"]))
    save_json(folder / "summary.json", summary)
    (folder / "variable.otf").write_bytes(blob)


if __name__ == "__main__":
    try:
        main(Path(sys.argv[1]))
    except Exception as error:
        sys.exit(f"{type(error).__name__}: {error}")
