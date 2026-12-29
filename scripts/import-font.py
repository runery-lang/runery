"""Read compiled outlines for Studio without changing the supplied file."""
import json
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

with TTFont(sys.argv[1]) as font:
    scale = 1000 / font["head"].unitsPerEm
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap() or {}
    outlines = {}
    for key in font.getGlyphOrder():
        pen = SVGPathPen(glyphs, ntos=lambda n: str(round(n, 3)))
        glyphs[key].draw(TransformPen(pen, (scale, 0, 0, scale, 0, 0)))
        outlines[key] = dict(d=pen.getCommands(), a=glyphs[key].width * scale)
    view = {chr(c): outlines[k] for c, k in cmap.items() if k in outlines}
    encoded = set(cmap.values())
    for key, value in outlines.items():
        if key not in encoded:
            view["/" + key] = value
    name = font["name"].getBestFullName() if "name" in font else None
    print(json.dumps(dict(name=name or Path(sys.argv[1]).stem, glyphs=view, pairs=[], findings=[])))
