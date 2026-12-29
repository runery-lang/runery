"""Proof one run directly from checked OpenType bytes, including CFF2 instances."""
import hashlib
from html import escape
import io
import json
import math
from pathlib import Path
import re
import sys

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont, TTLibError

from opentype import record, verify_proofs


def number(value):
    return f"{value:.5f}".rstrip("0").rstrip(".") or "0"


def color(value):
    if not isinstance(value, str) or not re.fullmatch(r"#[a-fA-F0-9]{3,4}|#[a-fA-F0-9]{6}(?:[a-fA-F0-9]{2})?|[a-zA-Z]+", value):
        raise ValueError("Use a hex or named SVG color")
    return value


def render_svg(font, names, run, location, options):
    glyphs = font.getGlyphSet(location=location or None)
    pad = options.get("padding", 40)
    if type(pad) not in (int, float) or not math.isfinite(pad) or pad < 0:
        raise ValueError("SVG padding must be a nonnegative number")
    title = options.get("title", font["name"].getBestFamilyName() + " / " + run["text"])
    if not isinstance(title, str) or re.search(r"[\x00-\x08\x0b-\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]", title):
        raise ValueError("Use plain text for the SVG title")
    fill = color(options.get("fill", "#000"))
    cache = {}
    left, bottom, right, top = 0, 0, run["advance"], 0
    content = []
    pen_x = 0
    for key, advance, (dx, dy), cluster in zip(run["glyphs"], run["advances"], run["offsets"], run["clusters"]):
        x = pen_x + dx
        pen_x += advance
        if key not in cache:
            glyph = glyphs[names[key]]
            outline = SVGPathPen(glyphs, ntos=number)
            bounds = BoundsPen(glyphs)
            glyph.draw(outline)
            glyph.draw(bounds)
            cache[key] = outline.getCommands(), bounds.bounds
        data, bounds = cache[key]
        if bounds is None:
            continue
        x1, y1, x2, y2 = bounds
        left, bottom = min(left, x + x1), min(bottom, dy + y1)
        right, top = max(right, x + x2), max(top, dy + y2)
        content.append(f'<path transform="translate({x} {dy})" data-glyph="{escape(names[key])}" data-cluster="{cluster}" d="{data}"/>')
    w, h = number(max(1, right - left + 2 * pad)), number(max(1, top - bottom + 2 * pad))
    paper = ""
    if "paper" in options:
        paper = f'<rect width="100%" height="100%" fill="{color(options["paper"])}"/>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 {w} {h}">'
            f'<title>{escape(title)}</title>{paper}<g fill="{fill}" '
            f'transform="translate({number(pad-left)} {number(pad+top)}) scale(1 -1)">'
            + "".join(content) + "</g></svg>")


def inspect(folder):
    request = json.loads((folder / "request.json").read_text(encoding="utf8"))
    blob = (folder / "font.otf").read_bytes()
    if "sha256" in request and hashlib.sha256(blob).hexdigest() != request["sha256"]:
        raise ValueError("The font bytes do not match this verification report")
    font = TTFont(io.BytesIO(blob), checkChecksums=2, recalcTimestamp=False, recalcBBoxes=False)
    if font.flavor in ("woff", "woff2"):
        # Verify the container first. HarfBuzz expects the unwrapped SFNT.
        font.flavor = None
        stream = io.BytesIO()
        font.save(stream)
        blob = stream.getvalue()
    mapping = record(request["names"], "verification.opentype.names")
    reverse = {name: key for key, name in mapping.items()}
    order = font.getGlyphOrder()[1:]
    if len(reverse) != len(mapping) or set(reverse) != set(order):
        raise ValueError("Glyph names in the font and the verification report disagree")
    names = {reverse[name]: name for name in order}
    layout_fields = {"features", "script", "language", "direction"}
    allowed = layout_fields | {"variations"}
    if request["svg"]:
        allowed |= {"title", "paper", "fill", "padding"}
    opts = record(request["options"], "shape options", allowed)
    location = record(opts.get("variations", {}), "variations")
    axes = {a.axisTag: a for a in font["fvar"].axes} if "fvar" in font else {}
    for tag, v in location.items():
        if tag not in axes:
            raise ValueError(f"Unknown variation axis {tag!r}. Available: {', '.join(axes) or 'none'}")
        axis = axes[tag]
        if type(v) not in (int, float) or not axis.minValue <= v <= axis.maxValue:
            raise ValueError(f"Axis {tag} must be between {axis.minValue} and {axis.maxValue}")
    proof = {"text": request["text"], **{k: v for k, v in opts.items() if k in layout_fields}}
    tags = [rec.FeatureTag for table in ("GSUB", "GPOS") if table in font
            for rec in font[table].table.FeatureList.FeatureRecord]
    run = verify_proofs(blob, names, [proof], location, tags)[0]
    result = render_svg(font, names, run, location, opts) if request["svg"] else run
    (folder / "proof.json").write_text(json.dumps(result, allow_nan=False), encoding="utf8")


if __name__ == "__main__":
    try:
        inspect(Path(sys.argv[1]))
    except (ValueError, TTLibError) as error:
        sys.exit(str(error))
