"""Build declarative OpenType layout and verify the actual emitted bytes.

Keys are source identifiers. Only glyph names validated here are interpolated
into feature text. A private-use charmap for *tests only* lets HarfBuzz visit
unencoded glyphs and inspect GPOS independently of normalization or GSUB.
"""
import re
import unicodedata

from fontTools.agl import UV2AGL
import uharfbuzz as hb

from opentype_metadata import integer, metadata, record


def sequence(value, where, allow_empty=False):
    if not isinstance(value, list) or (not value and not allow_empty):
        raise ValueError(f"{where} needs " + ("an array" if allow_empty else "a nonempty array"))
    return value


def valid_tag(tag, where):
    if not re.fullmatch("[A-Za-z][A-Za-z0-9]{3}", tag):
        raise ValueError(f"{where} needs a four-character OpenType tag, got {tag!r}")
    return tag


def font_for(blob, variations):
    font = hb.Font(hb.Face(blob))
    font.scale = (1000, 1000)
    if variations:
        font.set_variations(variations)
    return font


def shape(font, codepoints, keys, features, direction=None, script=None, language=None):
    buf = hb.Buffer()
    buf.add_codepoints(codepoints)
    if direction:
        buf.direction = direction
    if script:
        buf.script = script
    # Never let a machine's locale change a proof result.
    buf.language = language or "und"
    buf.guess_segment_properties()
    hb.shape(font, buf, features)
    glyphs = []
    for info in buf.glyph_infos:
        if not 0 < info.codepoint < len(keys):
            raise ValueError(f"Unexpected .notdef or unmapped glyph at cluster {info.cluster}")
        glyphs.append(keys[info.codepoint])
    positions = buf.glyph_positions
    advances = [pos.x_advance for pos in positions]
    return {
        "glyphs": glyphs, "clusters": [info.cluster for info in buf.glyph_infos],
        "advances": advances, "advance": sum(advances),
        "offsets": [[pos.x_offset, pos.y_offset] for pos in positions],
    }


def verify_proofs(blob, names, proofs, variations=None, available=None):
    """Check Unicode input with actual cmap, script detection and feature defaults."""
    sequence(proofs, "opentype.proofs", True)
    if not proofs:
        return []
    font = font_for(blob, variations)
    keys = [".notdef", *names]
    results = []
    for i, proof in enumerate(proofs):
        path = f"opentype.proofs[{i}]"
        record(proof, path, {"text", "features", "glyphs", "advance", "advances", "offsets",
                             "direction", "language", "script"})
        text = proof.get("text")
        if not isinstance(text, str) or not text or re.search(r"[\ud800-\udfff]", text):
            raise ValueError(f"{path}.text must be a nonempty Unicode string")
        direction = proof.get("direction")
        script = proof.get("script")
        language = proof.get("language")
        if "direction" in proof and direction not in ("ltr", "rtl"):
            raise ValueError(f"{path}.direction must be ltr or rtl")
        if "script" in proof and (not isinstance(script, str) or not re.fullmatch("[a-zA-Z]{4}", script)):
            raise ValueError(f"{path}.script needs a four-letter script code such as Latn")
        if "language" in proof and (not isinstance(language, str) or not re.fullmatch("[a-zA-Z0-9-]+", language)):
            raise ValueError(f"{path}.language needs a language tag such as en")
        features = record(proof.get("features", {}), path + ".features")
        for tag, value in features.items():
            valid_tag(tag, path + ".features")
            if type(value) is not bool:
                integer(value, f"{path}.features.{tag}", 0, 65535)
            if value and available is not None and tag not in available:
                raise ValueError(f"{path} enables missing feature {tag!r}. Available: {', '.join(available) or 'none'}")
        if "glyphs" in proof:
            for key in sequence(proof["glyphs"], path + ".glyphs"):
                if not isinstance(key, str) or key not in names:
                    raise ValueError(f"{path} expects unknown glyph key {key!r}")
        if "advance" in proof:
            integer(proof["advance"], path + ".advance", -2147483648, 2147483647)
        if "advances" in proof:
            for v in sequence(proof["advances"], path + ".advances"):
                integer(v, path + ".advances", -2147483648, 2147483647)
        if "offsets" in proof:
            for pt in sequence(proof["offsets"], path + ".offsets"):
                if not isinstance(pt, list) or len(pt) != 2 or any(type(v) is not int for v in pt):
                    raise ValueError(f"{path}.offsets needs pairs of integer x/y positions")
        try:
            actual = shape(font, list(map(ord, text)), keys, features, direction, script, language)
        except ValueError as error:
            raise ValueError(f"{path} {text!r}: {error}") from error
        for field in ("glyphs", "advance", "advances", "offsets"):
            if field in proof and proof[field] != actual[field]:
                raise ValueError(f"{path} {text!r} expected {field} {proof[field]!r}, got {actual[field]!r}")
        results.append({"text": text, **actual})
    return results


class Probe:
    """Direct access by glyph ID. The font's bytes are never changed."""

    def __init__(self, blob, names, features, variations):
        self.keys = [".notdef", *names]
        self.gids = {key: i for i, key in enumerate(self.keys)}
        self.parent = font_for(blob, variations)
        self.font = hb.Font(self.parent)
        funcs = hb.FontFuncs()
        funcs.set_nominal_glyph_func(lambda font, cp, user: cp - 0xF0000 if 0xF0000 < cp <= 0xFFFFF else 0)
        self.font.funcs = funcs
        self.off = {tag: False for tag in [*features, "kern", "mark", "mkmk"]}

    def run(self, keys, **features):
        codes = [0xF0000 + self.gids[key] for key in keys]
        return shape(self.font, codes, self.keys, {**self.off, **features}, "ltr", "Latn")


def verify_pairs(blob, names, pairs, features, variations=None, tolerance=0):
    """Measure pair adjustments in font units, even for an unencoded alternant."""
    probe = Probe(blob, names, features, variations)
    advances = {key: probe.parent.get_glyph_h_advance(probe.gids[key]) for key in names}
    measured = []
    for a, b, expected in pairs:
        result = probe.run([a, b], kern=True)
        value = result["advance"] - advances[a] - advances[b]
        if result["glyphs"] != [a, b] or abs(value - expected) > tolerance:
            raise ValueError(f"Kerning mismatch in {a!r} {b!r}: expected {expected}, got {value}")
        measured.append((a, b, value))
    return measured


def codepoint(value, where):
    if isinstance(value, str) and len(value) == 1:
        value = ord(value)
    if type(value) is not int or not 0 <= value <= 0x10FFFF or 0xD800 <= value <= 0xDFFF:
        raise ValueError(f"{where} needs a Unicode scalar as one character or an integer code point")
    return value


def production_name(key):
    if len(key) == 1:
        cp = ord(key)
        return UV2AGL.get(cp, f"uni{cp:04X}" if cp <= 0xFFFF else f"u{cp:X}")
    return key


def glyph_names(glyphs, overrides):
    names, unicode, cmap, owners = {}, {}, {}, {}
    record(overrides, "opentype.glyphs")
    for glyph in glyphs:
        key = glyph["key"]
        where = f"opentype.glyphs[{key!r}]"
        item = record(overrides.get(key, {}), where, {"name", "unicode"})
        if key == ".notdef":
            raise ValueError(".notdef is reserved for the generated missing glyph")
        name = item.get("name", production_name(key))
        if not isinstance(name, str) or not re.fullmatch("[a-zA-Z_][a-zA-Z_0-9.]{0,62}", name):
            raise ValueError(f"{where}.name must start with an ASCII letter or underscore, followed by "
                             "letters, digits, dots or underscores (63 characters maximum)")
        if name in owners:
            raise ValueError(f"Duplicate glyph name {name!r} for {owners[name]!r} and {key!r}. Set {where}.name")
        owners[name] = key
        names[key] = name
        mapping = item.get("unicode", key if len(key) == 1 else None)
        values = [] if mapping is None else (mapping if isinstance(mapping, list) else [mapping])
        unicode[key] = []
        for value in values:
            cp = codepoint(value, where + ".unicode")
            if cp in cmap:
                raise ValueError(f"Duplicate U+{cp:04X} for {owners[cmap[cp]]!r} and {key!r}")
            cmap[cp] = name
            unicode[key].append(cp)
    for key in overrides:
        if key not in names:
            raise ValueError(f"Unknown glyph key {key!r} in opentype.glyphs")
    if not cmap:
        raise ValueError("No encoded characters. Give at least one glyph a Unicode mapping in opentype.glyphs")
    if len(names) > 65534:
        raise ValueError("The font exceeds 65535 glyphs including .notdef")
    return names, unicode, cmap


def fixed_advances(cell, glyphs, pairs, unicode, marks):
    """Reject inconsistent raw metrics, including edits imported from a UFO."""
    integer(cell, "metadata.fixedPitch", 1, 32767)
    advances = {}
    for glyph in glyphs:
        key, advance = glyph["key"], glyph["advance"]
        codes = unicode[key]
        declared = any(isinstance(n, str) and "_" + n in glyph["anchors"] for n in marks)
        nonspacing = [unicodedata.category(chr(cp)) in ("Mn", "Me") for cp in codes]
        if any(nonspacing) and not all(nonspacing):
            raise ValueError(f"metadata.fixedPitch found mixed spacing and nonspacing mappings on {key!r}")
        expected = 0 if declared or any(nonspacing) else cell
        if advance != expected:
            raise ValueError(f"metadata.fixedPitch expected {expected} for {key!r}, got {advance}")
        advances[key] = expected
    for a, b, amount in pairs:
        if amount:
            raise ValueError(f"metadata.fixedPitch forbids kerning {a!r} {b!r} by {amount}")
    return advances


class Layout:
    """One interpretation of glyph identity and layout for all output formats."""

    def __init__(self, data):
        opts = record(data.get("opentype", {}), "opentype",
                      {"metadata", "glyphs", "features", "marks", "proofs"})
        self.meta = metadata(opts.get("metadata", {}), data["preset"]["family"])
        self.names, self.unicode, self.cmap = glyph_names(data["glyphs"], opts.get("glyphs", {}))
        self.features = record(opts.get("features", {}), "opentype.features")
        self.proofs = sequence(opts.get("proofs", []), "opentype.proofs", True)
        self.substitutions = []
        self.attachments = []
        self.ligatures = {}
        self.tags = []
        self.marks = sequence(opts.get("marks", []), "opentype.marks", True)
        self.code = []
        self.fixed = None
        if "fixedPitch" in self.meta:
            self.fixed = fixed_advances(self.meta["fixedPitch"], data["glyphs"], data.get("pairs", []),
                                        self.unicode, self.marks)
        for tag, rules in self.features.items():
            valid_tag(tag, "opentype.features")
            if tag == "size":
                raise ValueError("opentype.features.size is reserved for optical size parameters")
            if tag in {"mark", "mkmk", "kern"}:
                raise ValueError(f"{tag} is a positioning feature. Use glyph anchors or font.kern()")
            self.add_substitutions(tag, rules)
        self.add_marks(data["glyphs"], self.marks)

    def ref(self, key, where):
        if not isinstance(key, str) or key not in self.names:
            raise ValueError(f"{where} refers to unknown glyph {key!r}. Use the key passed to glyph()")
        # Escape even ordinary glyph names. 'by', 'from' and 'mark' are
        # perfectly good keys but keywords in feature file syntax.
        return "\\" + self.names[key]

    def add_feature(self, tag, lines):
        if lines:
            self.tags.append(tag)
            self.code += [f"feature {tag} {{", *lines, f"}} {tag};"]

    def add_substitutions(self, tag, rules):
        path = "opentype.features." + tag
        sequence(rules, path)
        taken, lines, skip_marks = set(), [], False
        for i, rule in enumerate(rules):
            where = f"{path}[{i}]"
            record(rule, where, {"from", "to", "alternates", "before", "after", "ignoreMarks"})
            ignore = rule.get("ignoreMarks", False)
            if not isinstance(ignore, bool) or (ignore and not self.marks):
                raise ValueError(f"{where}.ignoreMarks needs a boolean and declared mark classes")
            if ignore != skip_marks:
                lines.append("  lookupflag IgnoreMarks;" if ignore else "  lookupflag 0;")
                skip_marks = ignore
            src = rule.get("from")
            src = [src] if isinstance(src, str) else sequence(src, where + ".from")
            before = sequence(rule.get("before", []), where + ".before", True)
            after = sequence(rule.get("after", []), where + ".after", True)
            contextual = before or after
            def context(k):
                if isinstance(k, list):
                    return "[" + " ".join(self.ref(item, where) for item in sequence(k, where)) + "]"
                return self.ref(k, where)
            pattern = ([context(k) for k in before] +
                       [self.ref(k, where) + ("'" if contextual else "") for k in src] +
                       [context(k) for k in after])
            if tuple(pattern) in taken:
                raise ValueError(f"{where} duplicates an earlier input pattern in {tag}")
            taken.add(tuple(pattern))
            if ("to" in rule) == ("alternates" in rule):
                raise ValueError(f"{where} needs exactly one of to or alternates")
            if "alternates" in rule:
                dst = sequence(rule["alternates"], where + ".alternates")
                if len(src) != 1:
                    raise ValueError(f"{where} needs a single input glyph for alternates")
                replacement = "from [" + " ".join(self.ref(k, where) for k in dst) + "]"
                if len(set(dst)) != len(dst):
                    raise ValueError(f"{where} contains a duplicate alternate")
                cases = [[key] for key in dst]
            else:
                dst = rule["to"]
                dst = [dst] if isinstance(dst, str) else sequence(dst, where + ".to")
                if len(src) > 1 and len(dst) > 1:
                    raise ValueError(f"{where} cannot replace a sequence with another sequence")
                replacement = "by " + " ".join(self.ref(k, where) for k in dst)
                if len(src) > 1:
                    self.ligatures.setdefault(dst[0], set()).add(len(src))
                cases = [dst]
            lines.append("  sub " + " ".join(pattern) + " " + replacement + ";")
            for n, expected in enumerate(cases, 1):
                if expected == src:
                    raise ValueError(f"{where} substitutes a glyph with itself")
                if self.fixed is not None:
                    old = sum(self.fixed[key] for key in src)
                    new = sum(self.fixed[key] for key in expected)
                    if old != new:
                        raise ValueError(f"{where} changes fixedPitch advance from {old} to {new} "
                                         f"when replacing {src!r} with {expected!r}")
                sample = [k[0] if isinstance(k, list) else k for k in before + src + after]
                self.substitutions.append((where, tag, n, sample, len(before), expected))
        self.add_feature(tag, lines)

    def add_marks(self, glyphs, marks):
        # Use a separate lookup per attachment class. Multiple classes may
        # legitimately address different anchors on one mark.
        for i, name in enumerate(marks):
            if not isinstance(name, str) or not re.fullmatch("[A-Za-z][A-Za-z_0-9]*", name):
                raise ValueError(f"opentype.marks[{i}] needs an anchor name such as 'top'")
            if name in marks[:i]:
                raise ValueError(f"Duplicate mark class {name!r}")
        mark_keys = {g["key"] for g in glyphs if any("_" + n in g["anchors"] for n in marks)}
        mark_lines, stack_lines = [], []
        for i, name in enumerate(marks):
            group = "@MC" + str(i)
            inputs, receivers = [], []
            base, ligature, stack = [], [], []
            for g in glyphs:
                key, anchors = g["key"], g["anchors"]
                ref = self.ref(key, "opentype.marks")

                def point(anchor):
                    where = f"Anchor {key!r}.{anchor}"
                    return tuple(integer(round(v), where) for v in anchors[anchor])

                if "_" + name in anchors:
                    if g["advance"] != 0:
                        raise ValueError(f"Mark {key!r} has a _{name} anchor and must have zero advance")
                    x, y = point("_" + name)
                    self.code.append(f"markClass {ref} <anchor {x} {y}> {group};")
                    inputs.append((key, x, y))
                parts = sorted(int(m[1]) for a in anchors if (m := re.fullmatch(name + r"_([0-9]+)", a)))
                if parts:
                    if (name in anchors or key in mark_keys or len(parts) < 2
                            or parts != list(range(1, len(parts) + 1))
                            or any(f"{name}_{j}" not in anchors for j in parts)):
                        raise ValueError(f"Use consecutive {name}_1, {name}_2, … on ligature {key!r}, without {name}")
                    if key in self.ligatures and self.ligatures[key] != {len(parts)}:
                        raise ValueError(f"Ligature {key!r} has {len(parts)} {name} anchors but "
                                         f"substitutes {sorted(self.ligatures[key])} components")
                    points = [point(f"{name}_{j}") for j in parts]
                    tokens = [f"<anchor {x} {y}> mark {group}" for x, y in points]
                    ligature.append(f"  pos ligature {ref} " + " ligComponent ".join(tokens) + ";")
                    receivers.append((key, *points[-1], "mark"))
                elif name in anchors:
                    x, y = point(name)
                    if key in mark_keys:
                        stack.append(f"  pos mark {ref} <anchor {x} {y}> mark {group};")
                        receivers.append((key, x, y, "mkmk"))
                    else:
                        base.append(f"  pos base {ref} <anchor {x} {y}> mark {group};")
                        receivers.append((key, x, y, "mark"))
            if not inputs or not (base or ligature):
                raise ValueError(f"Mark class {name!r} needs both a {name} base anchor and a _{name} mark anchor")
            for kind, lines, target in (("Base", base, mark_lines), ("Lig", ligature, mark_lines),
                                        ("Stack", stack, stack_lines)):
                if lines:
                    tag = f"Attach{kind}{i}"
                    target.extend([f" lookup {tag} {{", *lines, f" }} {tag};"])
            # Cover every receiver and every mark without a quadratic scan.
            sample = next(r for r in receivers if r[-1] == "mark")
            self.attachments.extend((name, r, inputs[0]) for r in receivers)
            self.attachments.extend((name, sample, m) for m in inputs[1:])
        self.add_feature("mark", mark_lines)
        self.add_feature("mkmk", stack_lines)

    def fea(self, pairs):
        lines = list(self.code)
        if pairs:
            lines.append("feature kern {")
            for a, b, value in pairs:
                amount = integer(round(value), f"Kerning {a!r} {b!r}")
                lines.append(f"  pos {self.ref(a, 'kern')} {self.ref(b, 'kern')} {amount};")
            lines.append("} kern;")
        return "\n".join(lines)

    def verify(self, blob, pairs, variations=None, tolerance=0):
        probe = Probe(blob, self.names, self.features, variations)
        for cp, name in self.cmap.items():
            gid = probe.parent.get_nominal_glyph(cp)
            if not gid or self.names[probe.keys[gid]] != name:
                raise ValueError(f"HarfBuzz mapping mismatch at U+{cp:04X}, expected {name}")
        for where, tag, n, pattern, cluster, targets in self.substitutions:
            result = probe.run(pattern, **{tag: n})
            actual = [key for key, at in zip(result["glyphs"], result["clusters"]) if at == cluster]
            if actual != targets:
                raise ValueError(f"{where} did not fire on {pattern!r}, expected {targets!r}, got {actual!r}. "
                                 "Check ordering or overlapping substitutions")
            if self.fixed is not None and result["advance"] != sum(self.fixed[k] for k in pattern):
                raise ValueError(f"{where} changed the fixedPitch advance when shaping {pattern!r}")
        for name, (base, x, y, tag), (mark, dx, dy) in self.attachments:
            result = probe.run([base, mark], **{tag: True})
            expected = [x - dx - result["advances"][0], y - dy]
            if (any(abs(v - w) > tolerance for v, w in zip(result["offsets"][1], expected))
                    or result["advances"][1] != 0):
                raise ValueError(f"{tag} attachment {base!r} + {mark!r} ({name}) expected "
                                 f"{expected}, got {result['offsets'][1]}")
            if self.fixed is not None and result["advance"] != self.fixed[base]:
                raise ValueError(f"{tag} attachment changed the fixedPitch advance for {base!r}")
        tags = self.tags + (["kern"] if pairs else [])
        return {
            "names": self.names, "unicode": self.unicode, "metadata": self.meta,
            "features": tags,
            "substitutions": len(self.substitutions), "markChecks": len(self.attachments),
            "proofs": verify_proofs(blob, self.names, self.proofs, variations, tags),
        }
