"""Name, style and metrics policy for Runery's static OpenType export."""
import hashlib
import math
import re
import unicodedata
from fontTools.pens.basePen import NullPen
from fontTools.ttLib.tables.O_S_2f_2 import Panose

# Field names match the public API. UTF-16 names are preserved in the name
# table. CFF1's legacy Type 1 strings have a more restrictive character set.
NAME_FIELDS = {
    "copyright": 0, "trademark": 7, "manufacturer": 8, "designer": 9,
    "description": 10, "vendorURL": 11, "designerURL": 12, "license": 13,
    "licenseURL": 14, "sampleText": 19,
}
EMBEDDING = {"installable": 0, "restricted": 2, "preview": 4, "editable": 8}
METRICS = {
    "ascender", "descender", "lineGap", "capHeight", "xHeight",
    "underlinePosition", "underlineThickness",
}


def record(value, where, fields=None):
    if not isinstance(value, dict):
        raise ValueError(f"{where} must be an object")
    if fields is not None:
        for key in value:
            if key not in fields:
                raise ValueError(f"Unknown {where}.{key}. Choose from {', '.join(sorted(fields))}")
    return value


def integer(value, where, low=-32768, high=32767):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f"{where} must be an integer from {low} to {high}")
    return value


def label(value, where):
    if (not isinstance(value, str) or not value.strip() or
            re.search(r"[\x00-\x08\x0b-\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]", value)):
        raise ValueError(f"{where} must be nonempty text without control characters or isolated surrogates")
    return value.strip()


def ascii_label(value):
    return unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().strip()


def slug(value):
    text = re.sub("[^A-Za-z0-9]", "", ascii_label(value))
    if not text:
        text = "Runery" + hashlib.sha256(value.encode()).hexdigest()[:10]
    return text


def metadata(options, family):
    meta = record(options, "opentype.metadata", set(NAME_FIELDS) | METRICS | {
        "family", "style", "psName", "version", "weight", "width", "italicAngle",
        "vendorID", "embedding", "fixedPitch",
    })
    family = label(meta.get("family", family), "metadata.family")
    style = label(meta.get("style", "Regular"), "metadata.style")
    result = {"family": family, "style": style}
    for name in NAME_FIELDS:
        if name in meta:
            result[name] = label(meta[name], f"metadata.{name}")
    for name in sorted(METRICS.intersection(meta)):
        low = {"ascender": 1, "lineGap": 0, "capHeight": 0, "xHeight": 0,
               "underlineThickness": 0}.get(name, -32768)
        result[name] = integer(meta[name], f"metadata.{name}", low, 0 if name == "descender" else 32767)
    default_ps = slug(family) + "-" + slug(style)
    if len(default_ps) > 63:
        default_ps = default_ps[:52] + "-" + hashlib.sha256(default_ps.encode()).hexdigest()[:10]
    ps = meta.get("psName", default_ps)
    if not isinstance(ps, str) or not re.fullmatch("[A-Za-z0-9_.-]{1,63}", ps):
        raise ValueError("metadata.psName needs 1–63 ASCII letters, digits, '.', '_' or '-'")
    result["psName"] = ps
    version = str(meta.get("version", "1.000"))
    if not re.fullmatch(r"[0-9]{1,5}(?:\.[0-9]{1,3})?", version) or float(version) >= 32768:
        raise ValueError("metadata.version needs a number below 32768 with up to three decimal places")
    result["version"] = f"{float(version):.3f}"
    result["weight"] = integer(meta.get("weight", 700 if "Bold" in style.split() else 400),
                               "metadata.weight", 1, 1000)
    result["width"] = integer(meta.get("width", 5), "metadata.width", 1, 9)
    if "fixedPitch" in meta:
        result["fixedPitch"] = integer(meta["fixedPitch"], "metadata.fixedPitch", 1, 32767)
    angle = meta.get("italicAngle", 0)
    if type(angle) not in (int, float) or not -89 <= angle <= 89:
        raise ValueError("metadata.italicAngle must be a number between −89 and 89 degrees")
    result["italicAngle"] = angle
    vendor = meta.get("vendorID", "NONE")
    if not isinstance(vendor, str) or not re.fullmatch(r"[ -~]{4}", vendor):
        raise ValueError("metadata.vendorID needs exactly four printable ASCII characters")
    result["vendorID"] = vendor
    embedding = meta.get("embedding", "installable")
    if embedding not in tuple(EMBEDDING):
        raise ValueError("metadata.embedding must be one of " + ", ".join(EMBEDDING))
    result["embedding"] = embedding
    return result


def setup_tables(builder, chars, widths, source, cmap, meta, tag, top, bottom):
    family, style, ps = meta["family"], meta["style"], meta["psName"]
    angle = meta["italicAngle"]
    full = family + " " + style
    # Keep the four legacy style-linking slots separate from the full
    # typographic family. This keeps e.g. Medium and Regular installed together.
    words = style.split()
    bold = "Bold" in words
    italic = angle != 0 or "Italic" in words or "Oblique" in words
    linked_style = " ".join(s for s, flag in (("Bold", bold), ("Italic", italic)) if flag) or "Regular"
    suffix = " ".join(w for w in words if w not in {"Regular", "Bold", "Italic", "Oblique"})
    linked_family = family + (" " + suffix if suffix else "")
    builder.font["head"].fontRevision = float(meta["version"])
    builder.font["head"].macStyle = int(bold) | int(italic) << 1
    builder.setupNameTable({
        "familyName": linked_family,
        "styleName": linked_style,
        "typographicFamily": family,
        "typographicSubfamily": style,
        "uniqueFontIdentifier": ps + "-" + tag,
        "fullName": full, "psName": ps, "version": "Version " + meta["version"],
        **{field: meta[key] for key, field in NAME_FIELDS.items() if key in meta},
    })
    builder.setupCFF(ps, {
        "FullName": ascii_label(full) or ps, "FamilyName": ascii_label(family) or slug(family),
        "Weight": ascii_label(style) or "Regular", "version": meta["version"],
        "ItalicAngle": angle, "UnderlinePosition": meta.get("underlinePosition", -100),
        "UnderlineThickness": meta.get("underlineThickness", 50),
    }, chars, {})
    asc = meta.get("ascender", top)
    desc = meta.get("descender", bottom)
    gap = meta.get("lineGap", 0)
    slope = math.radians(-angle)
    builder.setupHorizontalMetrics(widths)
    builder.setupHorizontalHeader(
        ascent=asc, descent=desc, lineGap=gap,
        caretSlopeRise=round(math.cos(slope) * 1000) if angle else 1,
        caretSlopeRun=round(math.sin(slope) * 1000),
    )

    def height(letter):
        name = cmap.get(ord(letter))
        return round(source[name].bounds[3]) if name else 0

    selection = (128 | (1 if italic else 0) | (32 if bold else 0)
                 | (64 if not (bold or italic) else 0))
    builder.setupOS2(
        version=4, fsType=EMBEDDING[meta["embedding"]], fsSelection=selection,
        sTypoAscender=asc, sTypoDescender=desc, sTypoLineGap=gap,
        usWinAscent=max(top, asc), usWinDescent=max(-bottom, -desc),
        usWeightClass=meta["weight"], usWidthClass=meta["width"], achVendID=meta["vendorID"],
        sCapHeight=meta.get("capHeight", height("H")), sxHeight=meta.get("xHeight", height("x")),
        yStrikeoutPosition=round(0.6 * (meta.get("xHeight", height("x")) or 500)),
        yStrikeoutSize=meta.get("underlineThickness", 50),
    )
    builder.font["OS/2"].recalcCodePageRanges(builder.font)
    builder.setupPost(italicAngle=angle, underlinePosition=meta.get("underlinePosition", -100),
                      underlineThickness=meta.get("underlineThickness", 50))
    if "fixedPitch" in meta:
        builder.font["post"].isFixedPitch = 1
        builder.font["CFF "].cff.topDictIndex[0].isFixedPitch = 1
        # PANOSE Latin Text, monospaced proportion.
        builder.font["OS/2"].panose = Panose(bFamilyType=2, bProportion=9)


def verify_pitch(parsed, cell):
    """Check the serialized cell, including the generated zero-index glyph."""
    os2 = parsed["OS/2"]
    if parsed["post"].isFixedPitch != 1 or (os2.panose.bFamilyType, os2.panose.bProportion) != (2, 9):
        raise ValueError("metadata.fixedPitch was lost in post or OS/2 PANOSE")
    if os2.xAvgCharWidth != cell or parsed["hhea"].advanceWidthMax != cell:
        raise ValueError(f"metadata.fixedPitch expected {cell} in OS/2 and hhea metrics")
    # Static Type 2 charstrings have their own width, independent of hmtx.
    # CFF2 carries neither width operands nor a fixed-pitch Top DICT flag.
    cff = parsed["CFF "].cff.topDictIndex[0] if "CFF " in parsed else None
    if cff is not None and cff.isFixedPitch != 1:
        raise ValueError("metadata.fixedPitch was lost in the CFF Top DICT")
    for name in parsed.getGlyphOrder():
        width = parsed["hmtx"][name][0]
        if width != cell and (name == ".notdef" or width != 0):
            raise ValueError(f"metadata.fixedPitch expected {cell} for {name!r}, found {width}")
        if cff is not None:
            char = cff.CharStrings[name]
            char.draw(NullPen())
            if char.width != width:
                raise ValueError(f"metadata.fixedPitch found a CFF width mismatch for {name!r}")


def verify_metadata(parsed, meta):
    """Compare user-visible names and metrics with the serialized tables."""
    if "fixedPitch" in meta:
        verify_pitch(parsed, meta["fixedPitch"])
    expected = {
        16: meta["family"], 17: meta["style"], 6: meta["psName"],
        5: "Version " + meta["version"], 4: meta["family"] + " " + meta["style"],
    }
    expected.update({i: meta[key] for key, i in NAME_FIELDS.items() if key in meta})
    for identifier, text in expected.items():
        name = parsed["name"].getName(identifier, 3, 1, 0x409)
        if not name or name.toUnicode() != text:
            raise ValueError(f"OpenType name record {identifier} changed during compilation")
    tables = {
        "OS/2": {"usWeightClass": "weight", "usWidthClass": "width", "achVendID": "vendorID",
                 "sCapHeight": "capHeight", "sxHeight": "xHeight", "sTypoAscender": "ascender",
                 "sTypoDescender": "descender", "sTypoLineGap": "lineGap"},
        "hhea": {"ascent": "ascender", "descent": "descender", "lineGap": "lineGap"},
        "post": {"underlinePosition": "underlinePosition", "underlineThickness": "underlineThickness"},
    }
    for table, fields in tables.items():
        for attr, key in fields.items():
            if key in meta and getattr(parsed[table], attr) != meta[key]:
                raise ValueError(f"metadata.{key} changed in {table}.{attr}")
    if parsed["OS/2"].fsType != EMBEDDING[meta["embedding"]]:
        raise ValueError("metadata.embedding changed during compilation")
    if (abs(parsed["post"].italicAngle - meta["italicAngle"]) > 1 / 65536 or
            abs(parsed["head"].fontRevision - float(meta["version"])) > 1 / 65536):
        raise ValueError("Font revision or italic angle changed during compilation")
