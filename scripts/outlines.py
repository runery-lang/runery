"""Normalize source layers for inspection on the actual filled boundary."""
from fontTools.svgLib.path import parse_path
from fontTools.pens.basePen import BasePen
import pathops

class Contours(BasePen):
    def __init__(self, glyphset=None):
        super().__init__(glyphset)
        self.paths = []
    def _moveTo(self,p):
        self.start = self.last = p
        self.paths.append([])
    def _lineTo(self,p):
        self.paths[-1].append([self.last,p])
        self.last=p
    def _curveToOne(self,b,c,d):
        self.paths[-1].append([self.last,b,c,d])
        self.last=d
    def _closePath(self):
        if self.start!=self.last:
            self._lineTo(self.start)

def contours(shape):
    pen=Contours()
    shape.draw(pen)
    return pen.paths

def union(layers):
    shape=pathops.Path()
    for d in layers:
        part=pathops.Path()
        parse_path(d,part.getPen())
        part.simplify()
        shape.addPath(part)
    shape.simplify()
    return shape

def normalize(data):
    if data.get("format")!="counterform-outline/1" or data.get("em")!=1000:
        raise ValueError("Expected counterform-outline/1 in 1000-unit coordinates")
    return {g['key']:contours(union(g['layers'])) for g in data['glyphs']}

if __name__=='__main__':
    import json,sys
    json.dump(normalize(json.load(sys.stdin)),sys.stdout,separators=(',',':'),allow_nan=False)
